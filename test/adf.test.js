import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePage, hasToken, replaceInStep, textOf } from '../src/truth/adf.js';
import { T, code, P, H, OL, mention, doc } from './helpers.js';

const page = doc(
  H(2, 'Procedure'),
  OL([T('Drain '), code('pgbouncer-01'), T(' first.')], [T('Open https://grafana.example.net/d/payments-worker-health and watch it.')]),
  H(2, 'Step 3: rotate'),
  P(T('Run '), code('rotate certs now'), T(' on host db-7.internal.')),
  H(2, 'Escalation contacts'),
  OL([T('should not count as a step: '), code('fake-token-9')]),
  P(mention('acc-priya', '@Priya'), T(' and '), mention('acc-kaveri', '@Kaveri')),
  H(2, 'Page properties'),
  { type: 'table', content: [{ type: 'tableRow', content: [
    { type: 'tableCell', content: [P(T('Last reviewed'))] },
    { type: 'tableCell', content: [P({ type: 'date', attrs: { timestamp: String(Date.UTC(2026, 0, 15)) } })] }] }] },
);

test('steps come from ordered lists and Step headings, not from the escalation section', () => {
  const { steps } = parsePage(page);
  assert.deepEqual(steps.map((s) => s.label), ['Step 1', 'Step 2', 'Step 3: rotate']);
  assert.match(steps[0].text, /Drain pgbouncer-01 first/);
  assert.ok(!steps.some((s) => /fake-token-9/.test(s.text)));
});

test('tokens: inline code, hostnames, URL path segments, identifiers', () => {
  const { steps } = parsePage(page);
  const toks = (i) => steps[i].tokens.map((t) => t.token);
  assert.deepEqual(toks(0), ['pgbouncer-01']);
  assert.deepEqual(toks(1), ['grafana.example.net', 'payments-worker-health']);
  assert.deepEqual(toks(2), ['rotate certs now', 'db-7.internal']);
});

test('escalation section yields mentions with account ids; Last reviewed date node is read', () => {
  const p = parsePage(page);
  assert.equal(p.escalation.found, true);
  assert.deepEqual(p.escalation.mentions, [{ accountId: 'acc-priya', name: 'Priya' }, { accountId: 'acc-kaveri', name: 'Kaveri' }]);
  assert.equal(p.lastReviewed, '2026-01-15T00:00:00.000Z');
});

test('Last reviewed also reads from an ISO date in a table cell or a paragraph', () => {
  const row = (v) => doc({ type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [P(T('Last reviewed'))] }, { type: 'tableCell', content: [P(T(v))] }] }] });
  assert.equal(parsePage(row('2026-02-03')).lastReviewed, '2026-02-03T00:00:00.000Z');
  assert.equal(parsePage(doc(P(T('Last reviewed: 2026-02-04')))).lastReviewed, '2026-02-04T00:00:00.000Z');
  assert.equal(parsePage(doc(P(T('nothing here')))).lastReviewed, null);
});

test('hasToken is whole-token: no hit inside a longer identifier or hostname', () => {
  assert.ok(hasToken('Remove pgbouncer-01 from path', 'pgbouncer-01'));
  assert.ok(hasToken('stop PGBOUNCER-01.', 'pgbouncer-01'));
  assert.ok(!hasToken('pgbouncer-011 is new', 'pgbouncer-01'));
  assert.ok(!hasToken('my-pgbouncer-01', 'pgbouncer-01'));
  assert.ok(!hasToken('pgbouncer-01.prod.example', 'pgbouncer-01'));
  assert.ok(hasToken('Rename Payments Worker Health dashboard', 'Payments Worker Health'));
});

test('replaceInStep rewrites one step only and never mutates the input', () => {
  const before = JSON.stringify(page);
  const { doc: next, count } = replaceInStep(page, 1, 'pgbouncer-01', 'pgbouncer-02');
  assert.equal(count, 1);
  assert.equal(JSON.stringify(page), before);
  assert.match(textOf(next), /Drain pgbouncer-02 first/);
  assert.equal(replaceInStep(page, 2, 'pgbouncer-01', 'x').count, 0);
  assert.equal(replaceInStep(page, 1, 'missing-token', 'x').count, 0);
});

test('replaceInStep with an annotation keeps the token node intact and adds a bold tail node', () => {
  const { doc: next, count } = replaceInStep(page, 1, 'pgbouncer-01', 'pgbouncer-01 [STALE per PAY-1: update this step]');
  assert.equal(count, 1);
  const item = next.content[1].content[0].content[0].content;
  const tokenNode = item.find((n) => n.text === 'pgbouncer-01');
  assert.deepEqual(tokenNode.marks, [{ type: 'code' }]);
  const tailNode = item[item.indexOf(tokenNode) + 1];
  assert.equal(tailNode.text, ' [STALE per PAY-1: update this step]');
  assert.deepEqual(tailNode.marks, [{ type: 'strong' }]);
  assert.match(textOf(next), /Drain pgbouncer-01 \[STALE per PAY-1: update this step\] first\./);
  assert.ok(parsePage(next).steps[0].tokens.some((t) => t.token === 'pgbouncer-01'), 'token is still checkable');
});
