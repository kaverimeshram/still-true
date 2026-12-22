// Small ADF builders and fact builders shared by the unit tests.
export const T = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
export const code = (s) => T(s, [{ type: 'code' }]);
export const P = (...c) => ({ type: 'paragraph', content: c });
export const H = (level, s) => ({ type: 'heading', attrs: { level }, content: [T(s)] });
export const OL = (...items) => ({ type: 'orderedList', content: items.map((c) => ({ type: 'listItem', content: [P(...c)] })) });
export const mention = (id, text) => ({ type: 'mention', attrs: { id, text } });
export const doc = (...content) => ({ type: 'doc', version: 1, content });

export const work = (key, summary, resolvedAt, statusCategory = 'done') => ({ key, summary, statusCategory, resolvedAt, webUrl: `https://x/browse/${key}` });
export const ok = (rows, extra = {}) => ({ status: 'ok', rows, ...extra });
export const people = (...ids) => ok(ids.map((id) => ({ accountId: id, name: id })), { teamName: 'SRE On-call' });
export const REVIEWED = { at: '2026-03-01T00:00:00.000Z', source: 'page-property' };
export const NOW = new Date('2026-04-01T00:00:00.000Z');
