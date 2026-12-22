// Fake Forge SDK boundary for tests that drive the REAL src/index.js.
// @forge/kvs is backed by createMemoryKv(); @forge/api answers Confluence REST
// and Teamwork Graph like a site would: pages with ADF bodies and versions,
// spaces, labels, CQL search, teams, members, owners and Jira work items.
// Everything else (store, engine, orchestration, @forge/resolver) runs unmodified.
// Needs: node --test --experimental-test-module-mocks (see package.json).
import { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryKv } from '../src/core/store.js';

export const mem = createMemoryKv();
const kvs = {
  get: (k) => mem.get(k),
  set(k, v, o) {
    if (o?.keyPolicy === 'FAIL_IF_EXISTS' && mem._map.has(k)) return Promise.reject(new Error(`key ${k} already exists`));
    return mem.set(k, v);
  },
  delete: (k) => mem.delete(k),
  query() {
    let prefix = '', lim = 10, from = 0;
    const q = {
      where(field, cond) { assert.equal(field, 'key'); prefix = cond.beginsWith; return q; },
      limit(n) { lim = n; return q; },
      cursor(c) { from = Number(c); return q; },
      async getMany() {
        const all = (await mem.queryPrefix(prefix)).sort((a, b) => a.key.localeCompare(b.key));
        const next = from + lim;
        return { results: all.slice(from, next), nextCursor: next < all.length ? String(next) : undefined };
      },
    };
    return q;
  },
};
const WhereConditions = { beginsWith: (beginsWith) => ({ beginsWith }) };

export const CLOUD = 'site-1';
export const ari = {
  page: (id) => `ari:cloud:confluence:${CLOUD}:page/${id}`,
  space: (id) => `ari:cloud:confluence:${CLOUD}:space/${id}`,
  project: (id) => `ari:cloud:jira:${CLOUD}:project/${id}`,
  team: (id) => `ari:cloud:identity::team/${id}`,
};

// Confluence site. canEdit: pageIds the viewer may not edit are listed in readOnly;
// adminOf: space keys the viewer administers; hidden: pageIds the viewer cannot see.
export const site = {
  spaces: new Map(), pages: new Map(), calls: [], nextId: 1000,
  adminOf: new Set(), readOnly: new Set(), hidden: new Set(), putFails: null, createSpaceFails: null, indexLag: false, unindexed: new Set(),
  reset() {
    this.spaces.clear(); this.pages.clear(); this.calls.length = 0; this.nextId = 1000;
    this.adminOf = new Set(); this.readOnly = new Set(); this.hidden = new Set(); this.putFails = null; this.createSpaceFails = null; this.indexLag = false; this.unindexed = new Set();
  },
};
// Teamwork Graph. silent: GraphQL fields answered 200 with no rows (missing scope).
// failing: fields that throw like a platform auth error.
export const graphSite = {
  teamsBySpace: new Map(), members: new Map(), owners: new Map(), projects: new Map(), spacesByTeam: new Map(),
  silent: new Set(), failing: new Map(), calls: [],
  reset() {
    for (const m of [this.teamsBySpace, this.members, this.owners, this.projects, this.spacesByTeam]) m.clear();
    this.silent = new Set(); this.failing = new Map(); this.calls.length = 0;
  },
};
export const addSpace = (key, id = String(site.spaces.size + 100)) => { site.spaces.set(key, { id, key, name: key }); return site.spaces.get(key); };
export const addPage = ({ title, spaceKey, doc, labels = ['runbook'], createdAt = '2026-01-05T00:00:00.000Z' }) => {
  const id = String(site.nextId++);
  site.pages.set(id, { id, title, spaceId: site.spaces.get(spaceKey).id, version: 1, createdAt, doc, labels: new Set(labels) });
  return id;
};
export const addWork = (projectId, key, summary, { done = true, resolvedAt = null } = {}) => {
  const p = graphSite.projects.get(ari.project(projectId)) || { key: key.split('-')[0], items: [] };
  p.items.push({ key, summary, status: { name: done ? 'Done' : 'To Do', statusCategory: { key: done ? 'done' : 'new' } }, resolvedAt, webUrl: `https://site.example/browse/${key}` });
  graphSite.projects.set(ari.project(projectId), p);
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const spaceById = (id) => [...site.spaces.values()].find((s) => s.id === id);
const pageBody = (p) => ({ id: p.id, title: p.title, spaceId: p.spaceId, status: 'current', createdAt: p.createdAt, version: { number: p.version }, body: { atlas_doc_format: { value: JSON.stringify(p.doc) } } });

async function requestConfluence(r, opts = {}) {
  const url = r.value, method = opts.method || 'GET';
  site.calls.push({ method, url, body: opts.body });
  let m;
  if ((m = /^\/wiki\/api\/v2\/pages\/(\d+)\?body-format=atlas_doc_format$/.exec(url))) {
    const p = site.pages.get(m[1]);
    return p && !site.hidden.has(p.id) ? json(200, pageBody(p)) : json(404, {});
  }
  if ((m = /^\/wiki\/api\/v2\/pages\/(\d+)$/.exec(url))) {
    const p = site.pages.get(m[1]);
    if (!p) return json(404, {});
    if (method === 'DELETE') { site.pages.delete(p.id); return new Response(null, { status: 204 }); }
    if (method === 'PUT') {
      if (site.putFails) return json(site.putFails, { message: 'put failed' });
      if (site.readOnly.has(p.id)) return json(403, {});
      const body = JSON.parse(opts.body);
      if (body.version.number !== p.version + 1) return json(409, { message: 'version conflict' });
      p.doc = JSON.parse(body.body.value); p.version = body.version.number; p.title = body.title;
      return json(200, pageBody(p));
    }
  }
  if (url === '/wiki/api/v2/pages' && method === 'POST') {
    const b = JSON.parse(opts.body);
    const id = String(site.nextId++);
    site.pages.set(id, { id, title: b.title, spaceId: b.spaceId, version: 1, createdAt: new Date().toISOString(), doc: JSON.parse(b.body.value), labels: new Set() });
    if (site.indexLag) site.unindexed.add(id);
    return json(200, { id, title: b.title });
  }
  if (url === '/wiki/api/v2/spaces' && method === 'POST') {
    const b = JSON.parse(opts.body);
    if (site.createSpaceFails) return json(site.createSpaceFails, { message: 'no permission to create spaces' });
    if (site.spaces.has(b.key)) return json(400, { message: 'key taken' });
    const s = { id: String(site.nextId++), key: b.key, name: b.name };
    site.spaces.set(b.key, s); site.adminOf.add(b.key);
    return json(201, s);
  }
  if ((m = /^\/wiki\/api\/v2\/spaces\/(\d+)$/.exec(url))) { const s = spaceById(m[1]); return s ? json(200, s) : json(404, {}); }
  if ((m = /^\/wiki\/api\/v2\/spaces\?keys=([^&]+)&limit=1$/.exec(url))) { const s = site.spaces.get(decodeURIComponent(m[1])); return json(200, { results: s ? [s] : [] }); }
  if ((m = /^\/wiki\/api\/v2\/spaces\/(\d+)\/operations$/.exec(url))) {
    const s = spaceById(m[1]);
    return s ? json(200, { operations: site.adminOf.has(s.key) ? [{ operation: 'administer', targetType: 'space' }] : [{ operation: 'read', targetType: 'space' }] }) : json(404, {});
  }
  if ((m = /^\/wiki\/api\/v2\/pages\/(\d+)\/operations$/.exec(url))) {
    const p = site.pages.get(m[1]);
    return p ? json(200, { operations: site.readOnly.has(p.id) ? [{ operation: 'read', targetType: 'page' }] : [{ operation: 'update', targetType: 'page' }] }) : json(404, {});
  }
  if (url.startsWith('/wiki/rest/api/content/search?')) {
    const cql = new URLSearchParams(url.split('?')[1]).get('cql');
    const label = /label = "([^"]+)"/.exec(cql)?.[1], space = /space = "([^"]+)"/.exec(cql)?.[1], title = /title = "([^"]+)"/.exec(cql)?.[1];
    const rows = [...site.pages.values()].filter((p) => !site.hidden.has(p.id) && !site.unindexed.has(p.id)
      && (!label || p.labels.has(label)) && (!space || spaceById(p.spaceId)?.key === space) && (!title || p.title === title));
    return json(200, { results: rows.map((p) => ({ id: p.id, title: p.title, space: { key: spaceById(p.spaceId)?.key } })) });
  }
  if ((m = /^\/wiki\/rest\/api\/content\/(\d+)\/label$/.exec(url)) && method === 'POST') {
    for (const l of JSON.parse(opts.body)) site.pages.get(m[1]).labels.add(l.name);
    return json(200, {});
  }
  throw new Error(`fake Confluence has no route for ${method} ${url}`);
}

const FIELD = /(confluencePageOwners|atlassianTeamMembers|jiraSpaceWorkItems|atlassianTeamsBySpace|spacesByAtlassianTeam)\(/;
const edges = (rows, after, field) => {
  const from = after ? Number(after) : 0, page = rows.slice(from, from + 25), next = from + 25;
  return json(200, { data: { [field]: { edges: page.map((node) => ({ node })), pageInfo: { hasNextPage: next < rows.length, endCursor: next < rows.length ? String(next) : null } } } });
};
async function requestTeamworkGraph(query, variables, operationName) {
  assert.equal(operationName, /query\s+(\w+)/.exec(query)?.[1], 'operationName must name the operation in the query document');
  assert.match(operationName, /^[A-Za-z0-9]{3,}_[A-Za-z0-9]{4,}$/, 'Teamwork Graph demands an operation name shaped [company]_[operation]');
  // the live API rejects one field selected under two fragments when its nullability differs (FieldsConflict); only id is shared safely
  const seenFields = new Set();
  for (const [, , body] of query.matchAll(/\.\.\. on (\w+) \{([^{}]*)\}/g)) for (const f of body.trim().split(/\s+/).filter((x) => x !== 'id')) {
    assert.ok(!seenFields.has(f), `field "${f}" is selected under two fragments: the live graph answers FieldsConflict`);
    seenFields.add(f);
  }
  const field = FIELD.exec(query)?.[1];
  graphSite.calls.push({ field, variables });
  assert.ok(field, `fake graph has no field in: ${query.slice(0, 80)}`);
  if (graphSite.failing.has(field)) throw Object.assign(new Error(graphSite.failing.get(field)), { name: 'ForgeError' });
  if (graphSite.silent.has(field)) return edges([], null, field);
  const v = variables;
  const rows = ({
    confluencePageOwners: () => graphSite.owners.get(v.id) || [],
    atlassianTeamMembers: () => graphSite.members.get(v.teamAri) || [],
    jiraSpaceWorkItems: () => (graphSite.projects.get(v.spaceAri)?.items || []).map((i) => ({ id: `ari:cloud:jira:${CLOUD}:issue/${i.key}`, ...i })),
    atlassianTeamsBySpace: () => graphSite.teamsBySpace.get(v.spaceAri) || [],
    spacesByAtlassianTeam: () => graphSite.spacesByTeam.get(v.teamAri) || [],
  })[field]();
  return edges(rows, v.after, field);
}

const route = (s, ...v) => ({ value: s.reduce((a, p, i) => a + p + (i < v.length ? encodeURIComponent(v[i]) : ''), '') });
export const jiraSite = {
  issues: new Map(), comments: [], calls: [], commentFails: 0,
  reset() { this.issues.clear(); this.comments.length = 0; this.calls.length = 0; this.commentFails = 0; },
};
export const setIssue = (key, summary, { description = null, category = 'done', status = 'Done', resolved = new Date().toISOString() } = {}) =>
  jiraSite.issues.set(key, { key, fields: { summary, description, status: { name: status, statusCategory: { key: category } }, resolutiondate: category === 'done' ? resolved : null } });
async function requestJira(r, opts = {}) {
  const url = r.value, method = opts.method || 'GET';
  jiraSite.calls.push({ method, url, body: opts.body });
  let m;
  if (method === 'GET' && (m = /^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\?fields=/.exec(url))) {
    const i = jiraSite.issues.get(m[1]);
    return i ? json(200, { ...i, id: '1', self: 'https://api.atlassian.com/ex/jira/cloud-1/rest/api/3/issue/1' }) : json(404, {});
  }
  if (method === 'GET' && url === '/rest/api/3/serverInfo') return json(200, { baseUrl: 'https://site.example' });
  if (method === 'POST' && (m = /^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/comment$/.exec(url))) {
    if (jiraSite.commentFails) { jiraSite.commentFails -= 1; return json(500, { message: 'jira down' }); }
    const body = JSON.parse(opts.body).body;
    assert.equal(body.type, 'doc'); assert.equal(body.version, 1);
    jiraSite.comments.push({ key: m[1], body });
    return json(201, { id: String(jiraSite.comments.length) });
  }
  throw new Error(`fake Jira has no route for ${method} ${url}`);
}

const api = { asUser: () => ({ requestConfluence, requestTeamworkGraph }), asApp: () => ({ requestConfluence, requestJira }) };
mock.module('@forge/kvs', { namedExports: { kvs, WhereConditions } });
mock.module('@forge/api', { defaultExport: api, namedExports: { route } });
export const index = await import('../src/index.js');

export const user = (accountId, name = accountId) => ({ id: `ari:cloud:identity::user/${accountId}`, accountId, name });
export const callAs = (accountId, functionKey, payload, extension = {}) => index.resolver(
  { call: { functionKey, payload }, context: { extension, cloudId: CLOUD, accountId } },
  accountId ? { principal: { accountId } } : {},
);
export const ctx = (accountId) => ({ cloudId: CLOUD, accountId });
