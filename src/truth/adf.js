// Atlassian Document Format reader and editor for runbook pages.
// Pure JS. parsePage() finds the steps, the escalation section, @mentions,
// the "Last reviewed" page property and the checkable tokens inside each step.
// replaceInStep() rewrites one token inside one step and leaves every other
// node, mark and macro of the page untouched.

const CHILDREN = (n) => (Array.isArray(n?.content) ? n.content : []);

export function textOf(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return ' ';
  if (node.type === 'mention') return node.attrs?.text || '';
  if (node.type === 'inlineCard') return node.attrs?.url || '';
  if (node.type === 'date') return node.attrs?.timestamp ? new Date(Number(node.attrs.timestamp)).toISOString().slice(0, 10) : '';
  const parts = CHILDREN(node).map(textOf);
  return ['listItem', 'paragraph', 'heading', 'tableCell', 'tableHeader'].includes(node.type) ? parts.join('') : parts.join(' ');
}

const squash = (s) => s.replace(/\s+/g, ' ').trim();

const ESCALATION = /escalat|contact|owner/i;
const STEP_HEADING = /^step\s*\d+/i;
const BEFORE = '(?<![A-Za-z0-9_-]|[A-Za-z0-9]\\.)';
const AFTER = '(?![A-Za-z0-9_-]|\\.[A-Za-z0-9])';
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whole-token regex: pgbouncer-01 matches "stop pgbouncer-01." but not "pgbouncer-011" or "my-pgbouncer-01". */
export const tokenRegex = (token, flags = 'i') => new RegExp(BEFORE + escapeRe(token) + AFTER, flags);
export const hasToken = (text, token) => tokenRegex(token).test(text);

const IDENT = /[A-Za-z0-9]+(?:[-_.][A-Za-z0-9]+)+/g;
const URL_RE = /https?:\/\/[^\s)>\]"']+/g;
const tokenOk = (t) => t.length >= 4 && /[A-Za-z]/.test(t);

function urlTokens(url) {
  const out = [];
  try {
    const u = new URL(url);
    out.push(u.hostname);
    for (const seg of u.pathname.split('/')) if (seg && /[-_.\d]/.test(seg)) out.push(seg);
  } catch { /* not a URL */ }
  return out;
}

function inlineNodes(node, acc = []) {
  if (node.type === 'text' || node.type === 'inlineCard') acc.push(node);
  for (const c of CHILDREN(node)) inlineNodes(c, acc);
  return acc;
}

/** Checkable tokens of a step: inline code, hostnames, URL path segments, kebab/snake identifiers. */
export function tokensOf(blocks) {
  const found = new Map();
  const add = (t, kind) => { const k = t.toLowerCase(); if (tokenOk(t) && !found.has(k)) found.set(k, { token: t, kind }); };
  for (const block of blocks) {
    for (const n of inlineNodes(block)) {
      if (n.type === 'inlineCard') { urlTokens(n.attrs?.url || '').forEach((t) => add(t, 'url')); continue; }
      const text = n.text || '';
      if ((n.marks || []).some((m) => m.type === 'code')) { add(squash(text), 'code'); continue; }
      const href = (n.marks || []).find((m) => m.type === 'link')?.attrs?.href;
      if (href) urlTokens(href).forEach((t) => add(t, 'url'));
      for (const url of text.match(URL_RE) || []) urlTokens(url).forEach((t) => add(t, 'url'));
      for (const m of text.replace(URL_RE, ' ').match(IDENT) || []) add(m, 'identifier');
    }
  }
  return [...found.values()];
}

function mentionsOf(blocks) {
  const out = new Map();
  const walk = (n) => {
    if (n.type === 'mention' && n.attrs?.id) out.set(n.attrs.id, { accountId: n.attrs.id, name: (n.attrs.text || '').replace(/^@/, '') || null });
    CHILDREN(n).forEach(walk);
  };
  blocks.forEach(walk);
  return [...out.values()];
}

const dateIn = (x) => {
  if (x.type === 'date' && x.attrs?.timestamp) return new Date(Number(x.attrs.timestamp)).toISOString();
  for (const c of CHILDREN(x)) { const r = dateIn(c); if (r) return r; }
  return null;
};

function findLastReviewed(doc) {
  let found = null;
  const walk = (n) => {
    if (found) return;
    if (n.type === 'tableRow') {
      const cells = CHILDREN(n);
      if (/^\s*last reviewed\s*:?\s*$/i.test(textOf(cells[0] || {})) && cells[1]) {
        const iso = dateIn(cells[1]) || (/(\d{4}-\d{2}-\d{2})/.exec(textOf(cells[1])) || [])[1];
        if (iso && !Number.isNaN(Date.parse(iso))) found = new Date(iso).toISOString();
      }
    }
    if (n.type === 'paragraph') {
      const m = /last reviewed\s*:\s*(\d{4}-\d{2}-\d{2})/i.exec(textOf(n));
      if (m) found = new Date(m[1]).toISOString();
    }
    CHILDREN(n).forEach(walk);
  };
  walk(doc);
  return found;
}

/**
 * doc: ADF document. Returns { steps, escalation, lastReviewed } where each
 * step is { index, label, text, tokens, blocks } (blocks are live references
 * into doc, used only by replaceInStep) and escalation is { found, mentions }.
 */
export function parsePage(doc) {
  const steps = [];
  const esc = { found: false, blocks: [] };
  let heading = null, inEsc = false, escLevel = 0;
  const push = (label, blocks) => {
    steps.push({ index: steps.length + 1, label, text: squash(blocks.map(textOf).join(' ')), blocks, tokens: [] });
    return steps[steps.length - 1];
  };
  for (const node of CHILDREN(doc)) {
    if (node.type === 'heading') {
      const title = squash(textOf(node)), level = node.attrs?.level || 1;
      heading = null;
      if (inEsc && level <= escLevel) inEsc = false;
      if (ESCALATION.test(title)) { inEsc = true; escLevel = level; esc.found = true; continue; }
      if (STEP_HEADING.test(title)) { heading = push(title, []); heading.title = title; }
      continue;
    }
    if (inEsc) { esc.blocks.push(node); continue; }
    if (heading) { heading.blocks.push(node); heading.text = squash(`${heading.title} ${heading.blocks.map(textOf).join(' ')}`); continue; }
    if (node.type === 'orderedList') for (const li of CHILDREN(node)) push(`Step ${steps.length + 1}`, [li]);
  }
  for (const s of steps) s.tokens = tokensOf(s.blocks);
  return { steps, escalation: { found: esc.found, mentions: mentionsOf(esc.blocks) }, lastReviewed: findLastReviewed(doc) };
}

/**
 * Rewrites every whole-token occurrence of before inside step stepIndex. Returns { doc, count }; the input is not mutated.
 * When after is before plus a tail (an annotation), the token node is left exactly as it was and the tail is
 * inserted as a bold text node next to it, so the token stays checkable until a human verifies the step.
 */
export function replaceInStep(doc, stepIndex, before, after) {
  const copy = structuredClone(doc);
  const step = parsePage(copy).steps.find((s) => s.index === stepIndex);
  const tail = after.startsWith(before) && after.length > before.length ? after.slice(before.length) : null;
  let count = 0;
  const walk = (n) => {
    if (!Array.isArray(n.content)) return;
    if (!tail) {
      for (const c of n.content) if (c.type === 'text' && c.text) c.text = c.text.replace(tokenRegex(before, 'gi'), () => { count += 1; return after; });
    } else {
      n.content = n.content.flatMap((c) => {
        if (c.type !== 'text' || !c.text || !tokenRegex(before).test(c.text)) return [c];
        const parts = [];
        let at = 0;
        for (const m of c.text.matchAll(tokenRegex(before, 'gi'))) {
          const end = m.index + m[0].length;
          parts.push({ ...c, text: c.text.slice(at, end) });
          parts.push({ type: 'text', text: tail, marks: [...(c.marks || []).filter((k) => k.type !== 'code'), { type: 'strong' }] });
          at = end; count += 1;
        }
        if (at < c.text.length) parts.push({ ...c, text: c.text.slice(at) });
        return parts;
      });
    }
    n.content.forEach(walk);
  };
  (step?.blocks || []).forEach(walk);
  return { doc: copy, count };
}
