// Toolbar badge for a finished page report.
// Green check when every scorecard category is green; otherwise a grey badge whose number (the count of
// findings at the worst level) is drawn in that level's colour. Grey keeps the icon calm; the colour of
// the number carries the warning.

const GREY = '#5f6368';
const TEXT = { yellow: '#fdd663', red: '#f28b82' };

/**
 * @param {{overall: 'green'|'yellow'|'red', cats: {level: string, count?: number}[]}} score  from scorePage()
 * @returns {{text: string, bg: string, fg: string}}
 */
export function badgeFor(score) {
  if (score.overall === 'green') return { text: '✓', bg: '#1e8e3e', fg: '#ffffff' };
  const n = score.cats.filter(c => c.level === score.overall).reduce((t, c) => t + (c.count || 0), 0);
  return { text: n > 99 ? '99+' : n ? String(n) : '!', bg: GREY, fg: TEXT[score.overall] };
}
