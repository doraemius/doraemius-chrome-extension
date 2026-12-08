// CSV, Markdown and HTML escaping helpers.

/**
 * Redact IP addresses embedded inside longer host names (some CDNs write the visitor's public IP into the host,
 * e.g. 1-2-3-4_s-...akamaihd.net). Pure IP literals are kept: they are evidence (e.g. local-network probes).
 */
export function redactEmbeddedIp(s) {
  return String(s ?? '').replace(/(^|[^0-9])(\d{1,3})([-_.])(\d{1,3})\3(\d{1,3})\3(\d{1,3})(?=[^0-9]|$)/g, (m, pre, a, sep, b, c, d, off, str) => {
    const whole = str.replace(/^https?:\/\//, '').split(/[/:]/)[0];
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(whole)) return m; // the host itself is an IP literal
    return `${pre}[ip]`;
  });
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function toCsv(rows) {
  const cell = v => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // neutralize spreadsheet formula injection
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

function mdEscapeCell(s) {
  return String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function tableToMarkdown(rows) {
  if (!rows.length) return '';
  const width = Math.max(...rows.map(r => r.length));
  const pad = r => [...r, ...Array(width - r.length).fill('')].map(mdEscapeCell);
  const [head, ...body] = rows;
  return [
    '| ' + pad(head).join(' | ') + ' |',
    '| ' + Array(width).fill('---').join(' | ') + ' |',
    ...body.map(r => '| ' + pad(r).join(' | ') + ' |'),
  ].join('\n');
}

/** Page snapshot → clean Markdown (headings, paragraphs, lists, quotes, code, tables). */
export function snapshotToMarkdown(snap) {
  const out = [`# ${snap.title || snap.url}`, '', `Source: <${snap.url}>`, ''];
  for (const b of snap.blocks || []) {
    if (/^h\d$/.test(b.tag)) out.push('', '#'.repeat(Math.min(6, +b.tag[1] + 1)) + ' ' + b.text, '');
    else if (b.tag === 'li') out.push('- ' + b.text);
    else if (b.tag === 'blockquote') out.push('> ' + b.text, '');
    else if (b.tag === 'pre') out.push('```', b.text, '```', '');
    else if (b.tag === 'td') continue;
    else out.push(b.text, '');
  }
  for (const [i, t] of (snap.tables || []).entries()) {
    out.push('', `**Table ${i + 1}${t.caption ? ': ' + t.caption : ''}**`, '', tableToMarkdown(t.rows), '');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
