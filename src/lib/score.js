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
    text: sg.counts.high || sg.counts.medium ? [sg.counts.high && `${sg.counts.high} high`, sg.counts.medium && `${sg.counts.medium} medium`].filter(Boolean).join(' · ') + ' signals' : 'no suspicious signals', count: sg.counts.high + sg.counts.medium });

  const n = d.network;
  if (n) {
    const direct = n.ai.filter(a => a.kind === 'direct AI API call');
    const looking = n.ai.filter(a => a.kind === 'AI-looking endpoint');
    const widgets = n.ai.filter(a => a.kind === 'AI chat widget');
    const local = n.ai.filter(a => a.kind === 'in-browser AI model');
    const secret = n.exposedKeys.some(x => !/^Google/.test(x.kind));
    let level = 'green', text = 'no AI calls seen from the browser';
    if (n.aiSite) {
      const sent = looking.filter(a => / sent$/.test(a.name)).reduce((k, a) => k + a.evidence.length, 0);
      level = 'yellow'; text = `this site is an AI service (${n.aiSite})${sent ? ' · your messages go to it' : ''}`;
    }
    if (local.length) { level = 'yellow'; text = 'runs an AI model inside your browser (downloads model files)'; }
    if (widgets.length) { level = 'yellow'; text = `AI chat widget: ${widgets.map(w => w.name).join(', ')}`; }
    if (looking.length) { level = 'yellow'; text = `${plural(looking.length, 'AI-looking endpoint')}`; }
    if (direct.length) { level = 'yellow'; text = `calls ${direct.map(a => a.name).join(', ')} directly`; }
    if (secret) { level = 'red'; text = 'possible secret API key in page script'; }
    cats.push({ id: 'network', label: 'AI', level, text, count: direct.length + looking.length + widgets.length + local.length });

    const t = n.counts.thirdPartyHosts;
    cats.push({ id: 'network', label: 'Third parties', level: t > 20 ? 'red' : t > 5 ? 'yellow' : 'green', text: plural(t, 'third-party host'), count: t });
  }
  const overall = cats.reduce((w, c) => RANK[c.level] > RANK[w] ? c.level : w, 'green');
  const summary = cats.filter(c => c.level !== 'green').map(c => c.text);
  return { overall, cats, summary: summary.length ? summary.join(' · ') : 'Nothing notable found.' };
}
