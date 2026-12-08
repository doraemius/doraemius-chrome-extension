// Classical text analysis: tokenizing, keywords, extractive summary, readability.
// No models. Works on English and CJK via Intl.Segmenter.

const STOPWORDS = new Set(`a about above after again against all am an and any are as at be because been
before being below between both but by can could did do does doing down during each few for from further
had has have having he her here hers herself him himself his how i if in into is it its itself just me
more most my myself no nor not now of off on once only or other our ours ourselves out over own same she
should so some such than that the their theirs them themselves then there these they this those through
to too under until up very was we were what when where which while who whom why will with would you your
yours yourself yourselves also may might must one two new like get got use used using via per s t
的 了 和 是 在 我 有 他 这 中 大 来 上 个 国 到 说 们 为 子 也 你 地 出 道 就 以 对 着 能 而 要 于 之 与
因此 以及 或 等 被 將 从 從 所 其 並 但 如 即 及 該 此 這些 那些 一種 可以 我們 他們
の に は を た が で て と し れ さ ある いる も する から な こと として い や など なっ ない この ため その`
  .split(/\s+/).filter(Boolean));

const CJK_RE = /[぀-ヿ㐀-䶿一-鿿가-힯]/;
const CJK_GLOBAL = /[぀-ヿ㐀-䶿一-鿿가-힯]/g;

/** Remove citation markers such as [1], [12], [a], [note 3], [citation needed], [來源請求]. */
export function stripRefs(text) {
  return String(text || '').replace(/\[(?:\d{1,3}|[a-z]|note \d+|citation needed|來源請求|需要出典|要出典)\]/gi, '');
}

export function cjkRatio(text) {
  const letters = (text.match(/\p{L}/gu) || []).length;
  if (!letters) return 0;
  return (text.match(CJK_GLOBAL) || []).length / letters;
}

function segmenter(granularity) {
  return new Intl.Segmenter(undefined, { granularity });
}

/** Lower-cased word tokens, stopwords and 1-char Latin tokens removed. */
export function tokenize(text) {
  const out = [];
  for (const s of segmenter('word').segment(text)) {
    if (!s.isWordLike) continue;
    const w = s.segment.toLowerCase();
    if (STOPWORDS.has(w)) continue;
    if (/^\d+$/.test(w)) continue;
    if (!CJK_RE.test(w) && w.length < 2) continue;
    out.push(w);
  }
  return out;
}

export function sentences(text) {
  const out = [];
  for (const s of segmenter('sentence').segment(text)) {
    const t = s.segment.trim();
    if (t) out.push(t);
  }
  return out;
}

function idfTable(docs) {
  const df = new Map();
  for (const toks of docs) for (const w of new Set(toks)) df.set(w, (df.get(w) || 0) + 1);
  const n = docs.length;
  const idf = new Map();
  for (const [w, d] of df) idf.set(w, Math.log(1 + n / d));
  return idf;
}

/** Top keywords by term frequency × sentence-level IDF. Includes repeated bigrams. */
export function keywords(text, k = 12) {
  const sents = sentences(text).map(tokenize).filter(t => t.length);
  if (!sents.length) return [];
  const idf = idfTable(sents);
  const tf = new Map();
  for (const toks of sents) {
    for (const w of toks) tf.set(w, (tf.get(w) || 0) + 1);
    for (let i = 0; i + 1 < toks.length; i++) {
      const bg = toks[i] + ' ' + toks[i + 1];
      tf.set(bg, (tf.get(bg) || 0) + 1);
    }
  }
  const scored = [];
  for (const [w, f] of tf) {
    const isBigram = w.includes(' ');
    if (isBigram && f < 2) continue;
    const parts = w.split(' ');
    const id = parts.reduce((a, p) => a + idf.get(p), 0) / parts.length;
    scored.push({ term: w, count: f, score: f * id * (isBigram ? 1.5 : 1) });
  }
  scored.sort((a, b) => b.score - a.score || a.term.localeCompare(b.term));
  const picked = [];
  for (const s of scored) {
    if (picked.length >= k) break;
    // Skip a unigram already covered by a picked bigram.
    if (!s.term.includes(' ') && picked.some(p => p.term.split(' ').includes(s.term))) continue;
    picked.push(s);
  }
  const display = t => t.split(' ').every(p => CJK_RE.test(p)) ? t.replace(' ', '') : t;
  return picked.map(({ term, count }) => ({ term: display(term), count }));
}

/**
 * Extractive summary: picks the page's own sentences, never generates text.
 * Score = sum of TF-IDF of the sentence's words / sqrt(length) + small lead bonus.
 */
export function summarize(text, k = 6) {
  const all = sentences(text);
  const cjk = cjkRatio(text) > 0.3;
  const cand = all
    .map((s, i) => ({ s, i, toks: tokenize(s), score: 0 }))
    .filter(c => {
      const len = cjk ? c.s.length : c.s.split(/\s+/).length;
      return cjk ? len >= 12 && len <= 200 : len >= 6 && len <= 60;
    });
  if (!cand.length) return [];
  const idf = idfTable(cand.map(c => c.toks));
  const tf = new Map();
  for (const c of cand) for (const w of c.toks) tf.set(w, (tf.get(w) || 0) + 1);
  for (const c of cand) {
    const sum = c.toks.reduce((a, w) => a + tf.get(w) * idf.get(w), 0);
    const lead = c.i < 3 ? 0.15 : 0;
    c.score = sum / Math.sqrt(Math.max(c.toks.length, 1)) * (1 + lead);
  }
  const seen = new Set();
  const top = [...cand].sort((a, b) => b.score - a.score).filter(c => {
    const key = c.s.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, k);
  return top.sort((a, b) => a.i - b.i).map(c => c.s);
}

function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/** Reading stats. English: Flesch reading ease. CJK: characters per sentence. */
export function readability(text) {
  const sents = sentences(text);
  const cjk = cjkRatio(text) > 0.3;
  if (cjk) {
    const chars = /** @type {RegExpMatchArray} */ (text.match(CJK_GLOBAL)).length; // cjk > 0.3 guarantees a match
    return {
      script: 'cjk',
      characters: chars,
      sentences: sents.length,
      charsPerSentence: +(chars / sents.length).toFixed(1), // non-blank text has at least one sentence
      readingMinutes: +(chars / 400).toFixed(1),
    };
  }
  const words = text.match(/[A-Za-z][A-Za-z'’-]*/g) || [];
  const syl = words.reduce((a, w) => a + syllables(w), 0);
  const wps = sents.length ? words.length / sents.length : 0;
  const spw = words.length ? syl / words.length : 0;
  const flesch = words.length ? 206.835 - 1.015 * wps - 84.6 * spw : 0;
  return {
    script: 'latin',
    words: words.length,
    sentences: sents.length,
    wordsPerSentence: +wps.toFixed(1),
    fleschReadingEase: +Math.max(0, Math.min(100, flesch)).toFixed(0),
    readingMinutes: +(words.length / 230).toFixed(1),
  };
}

/** Regex entity extraction: emails, dates, prices, phone numbers. */
export function entities(text) {
  const uniq = arr => [...new Set(arr.map(s => s.trim()))].slice(0, 50);
  const months = 'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
  return {
    emails: uniq(text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []),
    dates: uniq([
      ...(text.match(/\b\d{4}-\d{2}-\d{2}\b/g) || []),
      ...(text.match(new RegExp(`\\b(?:${months})\\.? \\d{1,2},? \\d{4}\\b`, 'g')) || []),
      ...(text.match(new RegExp(`\\b\\d{1,2} (?:${months})\\.? \\d{4}\\b`, 'g')) || []),
      ...(text.match(/\d{4}年\d{1,2}月\d{1,2}日/g) || []),
    ]),
    prices: uniq(text.match(/(?:US\$|NT\$|[$€£¥₩])\s?\d{1,3}(?:[,.]\d{3})*(?:\.\d{1,2})?(?:\s?(?:k|K|M|million|billion))?/g) || []),
    phones: uniq((text.match(/(?:\+\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,4}\b/g) || [])
      .filter(p => p.replace(/\D/g, '').length >= 9)),
  };
}
