// The Jira seed and the demo runbooks must agree: seeded work items contradict exactly the
// three runbooks the demo says are STALE. Runs the real engine over both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { buildPlan } from '../seed/jira-plan.mjs';
import { buildDemoRunbooks } from '../src/core/seed.js';
import { parsePage } from '../src/truth/adf.js';
import { evaluate } from '../src/truth/engine.js';

const NOW = Date.UTC(2026, 11, 22);
const done = '2026-12-21T10:00:00.000Z';
const rows = buildPlan().map((p, i) => ({
  key: `PAY-${i + 1}`, summary: p.summary, statusCategory: p.done ? 'done' : 'new', resolvedAt: p.done ? done : null, webUrl: null,
}));
const ok = (r) => ({ status: 'ok', rows: r });
const team = { status: 'ok', teamName: 'SRE On-call', rows: [{ accountId: 'kamal' }, { accountId: 'sakib' }] };

const verdicts = () => Object.fromEntries(buildDemoRunbooks({ contactAccountId: 'priya', contactName: 'Priya Nair', now: NOW }).map((rb) => {
  const parsed = parsePage(rb.doc);
  const r = evaluate({
    page: { title: rb.title, version: 1 }, parsed, config: {}, flags: [], dismissed: new Set(), now: new Date(NOW),
    reviewed: { at: parsed.lastReviewed, source: 'page-property' },
    facts: { workItems: ok(rows), members: team, owners: ok([{ accountId: 'kamal' }]) },
  });
  return [rb.title, r.verdict];
}));

test('plan: 30 items, 14 Done, the four contradicting items come first', () => {
  const plan = buildPlan();
  assert.equal(plan.length, 30);
  assert.equal(plan.filter((p) => p.done).length, 14);
  assert.deepEqual(plan.slice(0, 4).map((p) => p.contradicts), [true, true, true, true]);
  assert.equal(new Set(plan.map((p) => p.summary)).size, 30);
});

test('seeded PAY work makes Payments, Kafka and TLS runbooks STALE; DR is STALE by its contact; the rest are not', () => {
  assert.deepEqual(verdicts(), {
    'Payments DB failover': 'STALE', 'Kafka consumer lag': 'STALE', 'TLS certificate rotation': 'STALE',
    'DR restore': 'STALE', 'Auth0 degradation': 'TRUSTED', 'CDN purge': 'TRUSTED',
  });
});

test('must-fail: without the four contradicting items the Kafka and TLS runbooks are TRUSTED again', () => {
  rows.splice(0, 4);
  try {
    const v = verdicts();
    assert.equal(v['Kafka consumer lag'], 'TRUSTED');
    assert.equal(v['TLS certificate rotation'], 'TRUSTED');
    assert.equal(v['Payments DB failover'], 'STALE', 'escalation contact is still outside the team');
  } finally { buildPlan().slice(0, 4).forEach((p, i) => rows.splice(i, 0, { key: `PAY-${i + 1}`, summary: p.summary, statusCategory: 'done', resolvedAt: done, webUrl: null })); }
});

test('seed script --dry prints the plan without credentials', () => {
  const out = execFileSync('node', ['seed/jira-seed.mjs', '--dry'], { env: { PATH: process.env.PATH }, encoding: 'utf8' });
  assert.match(out, /Remove pgbouncer-01 from payments path/);
  assert.match(out, /30 items, 14 Done, 4 contradicting/);
});
