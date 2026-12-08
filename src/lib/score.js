// Traffic-light scorecard for a page report: one colour per category plus a one-line summary.
// Thresholds are this project's judgement, not a standard.
const RANK = { green: 0, gray: 0, yellow: 1, red: 2 };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function scorePage(d) {
  const cats = [];
  const k = d.privacy.counts.known;
  cats.push({ id: 'privacy', label: 'Trackers', level: k >= 10 ? 'red' : k ? 'yellow' : 'green', text: k ? plural(k, 'known tracker') : 'no known trackers', count: k });

  const sg = d.signals;
  if (sg) cats.push({ id: 'signals', label: 'Signals', level: sg.counts.high ? 'red' : sg.counts.medium ? 'yellow' : 'green',
    text: sg.counts.high || sg.counts.medium ? [sg.counts.high && `${sg.counts.high} high`, sg.counts.medium && `${sg.counts.medium} medium`].filter(Boolean).join(' · ') + (sg.counts.high + sg.counts.medium === 1 ? ' signal' : ' signals') : 'no suspicious signals', count: sg.counts.high + sg.counts.medium });

  const n = d.network;
  if (n) {
    const direct = n.ai.filter(a => a.kind === 'direct AI API call');
    const looking = n.ai.filter(a => a.kind === 'AI-looking endpoint');
    const widgets = n.ai.filter(a => a.kind === 'AI chat widget');
    const local = n.ai.filter(a => a.kind === 'in-browser AI model');
    const builtIn = n.ai.filter(a => a.kind === 'built-in browser AI');
    const engines = n.ai.filter(a => a.kind === 'local AI engine');
    const frames = n.ai.filter(a => a.kind === 'embedded AI app');
    const secret = n.exposedKeys.some(x => !/^Google/.test(x.kind));
    let level = 'green', text = 'no AI calls seen from the browser';
    if (n.aiSite) {
      const sent = looking.filter(a => / sent$/.test(a.name)).reduce((total, a) => total + a.evidence.length, 0);
      level = 'yellow'; text = `this site is an AI service (${n.aiSite})${sent ? ' · your messages go to it' : ''}`;
    }
    if (frames.length) { level = 'yellow'; text = 'embedded app from an AI demo host; open it directly to analyze it'; }
    if (builtIn.length) { level = 'yellow'; text = `uses the browser's built-in AI (${builtIn.map(a => a.name.split(' ')[0]).join(', ')})`; }
    if (engines.length) { level = 'yellow'; text = `talks to an AI engine on your computer (${engines.map(a => a.name).join(', ')})`; }
    if (local.length) { level = 'yellow'; text = 'runs an AI model inside your browser (downloads model files)'; }
    if (widgets.length) { level = 'yellow'; text = `AI chat widget: ${widgets.map(w => w.name).join(', ')}`; }
    // On an AI site its own chat endpoint is expected; keep the AI-site wording (and its "messages go to it" note).
    if (looking.length && !n.aiSite) { level = 'yellow'; text = `${plural(looking.length, 'AI-looking endpoint')}`; }
    if (direct.length) { level = 'yellow'; text = `calls ${direct.map(a => a.name).join(', ')} directly`; }
    const kinds = (n.aiKinds || []).filter(x => x.confidence !== 'possible');
    if (kinds.length && !direct.length) { level = 'yellow'; text = kinds.map(x => `${x.kind} (${x.confidence})`).join(' · '); }
    if (secret) { level = 'red'; text = 'possible secret API key in page script'; }
    const found = direct.length + looking.length + widgets.length + local.length + builtIn.length + engines.length + frames.length;
    // A non-green row always shows a number (an AI site, or an AI kind seen only by the classifier, counts as one).
    cats.push({ id: 'network', label: 'AI', level, text, count: level === 'green' ? found : Math.max(found, kinds.length, n.aiSite ? 1 : 0, 1) });

    const t = n.counts.thirdPartyHosts;
    cats.push({ id: 'network', label: 'Third parties', level: t > 20 ? 'red' : t > 5 ? 'yellow' : 'green', text: plural(t, 'third-party host'), count: t });
  }
  const overall = cats.reduce((w, c) => RANK[c.level] > RANK[w] ? c.level : w, 'green');
  const summary = cats.filter(c => c.level !== 'green').map(c => c.text);
  return { overall, cats, summary: summary.length ? summary.join(' · ') : 'Nothing notable found.' };
}
