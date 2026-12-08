// Service worker. Chrome grants page access (activeTab) to the toolbar-icon click and keyboard shortcut,
// not to the side panel, so every page read happens here and the panel receives the results.
import { takeSnapshot, scrollToHeading, collectRequests, askPageAi, askBuiltInAi } from './content/snapshot.js';
import { aiProbe } from './content/ai-probe.js';

const FUNCS = { snapshot: takeSnapshot, jump: scrollToHeading, collect: collectRequests, probe: aiProbe, askPage: askPageAi, askBuiltIn: askBuiltInAi };
const snapKey = tabId => `snap:${tabId}`;

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
});

async function exec(tabId, fn, args = []) {
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func: FUNCS[fn], args, ...(fn === 'probe' || fn === 'askBuiltIn' ? { world: 'MAIN' } : {}) });
  return result;
}

async function snapshotTab(tab) {
  try {
    const snap = await exec(tab.id, 'snapshot');
    if (!snap) throw new Error('empty snapshot');
    try {
      const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: aiProbe });
      snap.aiProbe = result;
    } catch { /* page blocked it */ }
    await chrome.storage.session.set({ [snapKey(tab.id)]: snap });
    chrome.runtime.sendMessage({ type: 'snapshot', tabId: tab.id, windowId: tab.windowId }).catch(() => {});
  } catch (err) {
    chrome.runtime.sendMessage({ type: 'snapshot-error', tabId: tab.id, windowId: tab.windowId, error: String(err && err.message || err) }).catch(() => {});
  }
}

function invoke(tab) {
  if (!tab || tab.id == null) return;
  // sidePanel.open must run synchronously inside the user gesture, before any await.
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  snapshotTab(tab);
}

chrome.action.onClicked.addListener(invoke);
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'run-report') invoke(tab);
});

// The panel asks the worker to run page functions (re-run, Watch live, outline jumps).
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'exec' || !FUNCS[msg.fn]) return false;
  const run = msg.fn === 'snapshot'
    ? chrome.tabs.get(msg.tabId).then(snapshotTab).then(() => ({ ok: true }))
    : exec(msg.tabId, msg.fn, msg.args || []).then(result => ({ ok: true, result }));
  run.catch(err => ({ ok: false, error: String(err && err.message || err) })).then(sendResponse);
  return true; // async response
});

chrome.tabs.onRemoved.addListener(tabId => chrome.storage.session.remove(snapKey(tabId)).catch(() => {}));
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === 'loading') chrome.storage.session.remove(snapKey(tabId)).catch(() => {});
});
