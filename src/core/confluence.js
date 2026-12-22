// Confluence REST wrappers. Every UI call runs as the viewing user (asUser), so
// page text, labels and edits obey that user's own permissions. v2 for pages
// and spaces; the v1 content search is the only endpoint that filters by label.
import api, { route } from '@forge/api';

export class ConfluenceError extends Error {
  constructor(status, message) { super(message); this.name = 'ConfluenceError'; this.status = status; }
}

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

export const createConfluence = (principal) => {
async function call(path, options = {}) {
  const response = await principal().requestConfluence(path, { headers: JSON_HEADERS, ...options });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error(`Confluence ${options.method || 'GET'} ${String(path.value ?? path).split('?')[0]} answered ${response.status}: ${detail.slice(0, 300)}`);
    throw new ConfluenceError(response.status, `Confluence HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`);
  }
  return response.status === 204 ? null : response.json();
}

const confluence = {
  async getPage(id) {
    const p = await call(route`/wiki/api/v2/pages/${id}?body-format=atlas_doc_format`);
    const raw = p.body?.atlas_doc_format?.value;
    return {
      id: String(p.id), title: p.title, spaceId: String(p.spaceId), status: p.status || 'current',
      version: p.version?.number || 1, createdAt: p.createdAt || p.version?.createdAt,
      doc: raw ? JSON.parse(raw) : { type: 'doc', version: 1, content: [] },
    };
  },

  async putPage(page, doc, message) {
    return call(route`/wiki/api/v2/pages/${page.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        id: page.id, status: 'current', title: page.title,
        body: { representation: 'atlas_doc_format', value: JSON.stringify(doc) },
        version: { number: page.version + 1, message },
      }),
    });
  },

  async getSpace(id) { const s = await call(route`/wiki/api/v2/spaces/${id}`); return { id: String(s.id), key: s.key, name: s.name }; },

  async spaceByKey(key) {
    const r = await call(route`/wiki/api/v2/spaces?keys=${key}&limit=1`);
    const s = (r.results || [])[0];
    if (!s) throw new ConfluenceError(404, `No Confluence space with key ${key} that you can see.`);
    return { id: String(s.id), key: s.key, name: s.name };
  },

  /** Creates a global space as the viewer, who becomes its admin. */
  async createSpace({ key, name }) {
    const s = await call(route`/wiki/api/v2/spaces`, { method: 'POST', body: JSON.stringify({ key, name }) });
    return { id: String(s.id), key: s.key, name: s.name };
  },

  /** Space admin right, read from the viewer's own operations on the space. */
  async canAdminSpace(key) {
    const space = await confluence.spaceByKey(key);
    const r = await call(route`/wiki/api/v2/spaces/${space.id}/operations`);
    return (r.operations || []).some((o) => o.operation === 'administer' && o.targetType === 'space');
  },

  async canUpdatePage(id) {
    const r = await call(route`/wiki/api/v2/pages/${id}/operations`);
    return (r.operations || []).some((o) => o.operation === 'update' && o.targetType === 'page');
  },

  /** Pages carrying the runbook label the viewer can see, optionally in one space. */
  async searchRunbooks({ spaceKey, label = 'runbook', limit = 25 } = {}) {
    const cql = `type = page AND label = "${label}"${spaceKey ? ` AND space = "${spaceKey}"` : ''} order by title`;
    const r = await call(route`/wiki/rest/api/content/search?cql=${cql}&limit=${limit}&expand=space`);
    return (r.results || []).map((c) => ({ id: String(c.id), title: c.title, spaceKey: c.space?.key || null }));
  },

  async findByTitle(title, spaceKey) {
    const safe = String(title).replace(/["\\]/g, ' ');
    const cql = `type = page AND title = "${safe}"${spaceKey ? ` AND space = "${spaceKey}"` : ''}`;
    const r = await call(route`/wiki/rest/api/content/search?cql=${cql}&limit=5&expand=space`);
    return (r.results || []).map((c) => ({ id: String(c.id), title: c.title, spaceKey: c.space?.key || null }));
  },

  async createPage({ spaceId, title, doc }) {
    const p = await call(route`/wiki/api/v2/pages`, {
      method: 'POST',
      body: JSON.stringify({ spaceId, status: 'current', title, body: { representation: 'atlas_doc_format', value: JSON.stringify(doc) } }),
    });
    return { id: String(p.id), title: p.title };
  },

  async addLabel(id, name) {
    await call(route`/wiki/rest/api/content/${id}/label`, { method: 'POST', body: JSON.stringify([{ prefix: 'global', name }]) });
  },

  async deletePage(id) { await call(route`/wiki/api/v2/pages/${id}`, { method: 'DELETE' }); },
};
return confluence;
};

export const confluence = createConfluence(() => api.asUser());
// The Jira trigger has no viewer: it reads runbooks as the app.
export const confluenceAsApp = createConfluence(() => api.asApp());
