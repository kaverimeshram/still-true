import test from 'node:test';
import assert from 'node:assert/strict';
import { createGraph, readConnection, MAX_PAGES, pageAri, isAri } from '../src/truth/graph.js';

const resp = (body, status = 200) => new Response(JSON.stringify(body), { status });
const conn = (field, nodes, hasNextPage = false, endCursor = null) => ({ data: { [field]: { edges: nodes.map((node) => ({ node })), pageInfo: { hasNextPage, endCursor } } } });

test('readConnection: rows, denied and failed are told apart', () => {
  assert.deepEqual(readConnection({ body: conn('f', [{ id: 'a' }]) }, 'f').nodes, [{ id: 'a' }]);
  assert.ok(readConnection({ status: 403, body: null }, 'f').denied);
  assert.ok(readConnection({ body: { errors: [{ message: 'Missing scope read:graph:team:atlassian' }] } }, 'f').denied);
  assert.ok(readConnection({ status: 500, body: null }, 'f').failed);
  assert.ok(readConnection({ error: Object.assign(new Error('boom'), { status: 401 }) }, 'f').denied);
  assert.ok(readConnection({ error: new Error('socket hang up') }, 'f').failed);
  assert.deepEqual(readConnection({ body: conn('f', [{}]) }, 'f').nodes, []);
});

test('work item reads page through cursors, dedupe by key, and share one cache per request', async () => {
  let calls = 0;
  const request = async (q, v) => {
    calls += 1;
    return v.after ? resp(conn('jiraSpaceWorkItems', [{ key: 'P-2', summary: 'b', status: { statusCategory: { key: 'done' } }, resolvedAt: 'x' }])) : resp(conn('jiraSpaceWorkItems', [{ key: 'P-1', summary: 'a', status: { statusCategory: { key: 'done' } } }, { key: 'P-1', summary: 'a' }], true, 'c1'));
  };
  const cache = new Map();
  const g = createGraph({ request, cache });
  const r = await g.workItems(['ari:cloud:jira:s:project/1']);
  assert.deepEqual(r.rows.map((x) => x.key), ['P-1', 'P-2']);
  assert.equal(r.rows[0].statusCategory, 'done');
  assert.equal(calls, 2);
  await createGraph({ request, cache }).workItems(['ari:cloud:jira:s:project/1']);
  assert.equal(calls, 2, 'second read of the same project is served from the request cache');
});

test('a read that never ends stops at MAX_PAGES and reports truncated', async () => {
  let calls = 0;
  const request = async () => { calls += 1; return resp(conn('jiraSpaceWorkItems', [{ key: `P-${calls}` }], true, String(calls))); };
  const r = await createGraph({ request }).workItems(['ari:cloud:jira:s:project/1']);
  assert.equal(calls, MAX_PAGES);
  assert.equal(r.truncated, true);
});

test('unmapped config and failures are reported, not thrown', async () => {
  const g = createGraph({ request: async () => { throw Object.assign(new Error('forbidden'), { status: 403 }); } });
  assert.equal((await g.members(null)).status, 'unmapped');
  assert.equal((await g.workItems([])).status, 'unmapped');
  assert.equal((await g.members('ari:cloud:identity::team/1', 'T')).status, 'denied');
  assert.equal((await g.owners('c', '1')).status, 'denied');
});

test('ARI helpers', () => {
  assert.equal(pageAri('c1', '42'), 'ari:cloud:confluence:c1:page/42');
  assert.ok(isAri('ari:cloud:jira:c1:project/10001'));
  assert.ok(!isAri('PAY'));
});
