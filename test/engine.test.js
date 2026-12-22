import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, suggestionFor, verdictLabel } from '../src/truth/engine.js';
import { parsePage } from '../src/truth/adf.js';
import { T, code, P, H, OL, mention, doc, work, ok, people, REVIEWED, NOW } from './helpers.js';

const runbook = doc(
  H(2, 'Procedure'),
  OL([T('Drain '), code('pgbouncer-01'), T('.')], [T('Watch '), code('Payments Worker Health'), T(' for ten minutes.')], [T('Rotate with '), code('letsencrypt-staging'), T('.')]),
  H(2, 'Escalation contacts'),
  P(mention('acc-sakib', '@Sakib')),
);
const parsed = parsePage(runbook);
const withPriya = parsePage(doc(H(2, 'Procedure'), OL([T('Drain it.')]), H(2, 'Escalation contacts'), P(mention('acc-priya', '@Priya'), T(' and '), mention('acc-sakib', '@Sakib'))));
const AFTER = '2026-03-20T00:00:00.000Z';   // after REVIEWED.at
const BEFORE = '2026-02-10T00:00:00.000Z';  // before REVIEWED.at

const run = (over = {}) => evaluate({
  page: { title: 'Payments', version: 1 }, parsed: over.parsed || parsed,
  facts: { workItems: ok([work('PAY-0', 'Fix typo in docs', AFTER)]), members: people('acc-sakib', 'acc-kaveri'), owners: ok([{ accountId: 'acc-sakib', name: 'Sakib' }]), ...over.facts },
  config: over.config || {}, flags: over.flags || [], dismissed: over.dismissed || new Set(),
  reviewed: over.reviewed || REVIEWED, now: over.now || NOW,
});
const rules = (r) => r.findings.map((f) => f.rule);

test('identifier token takes the identifier from a longer target, prose targets stay whole', () => {
  assert.equal(suggestionFor('pg-replica-02', 'Replace pg-replica-02 with pg-replica-03 after instance resize', 'PAY-31').after, 'pg-replica-03');
  assert.equal(suggestionFor('Payments Worker Health', 'Rename Payments Worker Health to svc-payments consumer board', 'PAY-2').after, 'svc-payments consumer board');
});

test('R1 fires on a Done item after review with a change verb that names a step token', () => {
  const r = run({ facts: { workItems: ok([work('PAY-1', 'Remove pgbouncer-01 from payments path', AFTER)]) } });
  assert.equal(r.verdict, 'STALE');
  const f = r.findings.find((x) => x.rule === 'STEP_CONTRADICTED');
  assert.equal(f.step.index, 1);
  assert.equal(f.evidence.key, 'PAY-1');
  assert.equal(f.evidence.doneAt, AFTER);
  assert.match(f.step.text, /pgbouncer-01/);
  assert.match(f.suggestion.after, /pgbouncer-01 \[STALE per PAY-1/);
});

test('R1 renames suggest the new name: "Rename A to B" and "Migrate from A to B"', () => {
  const r = run({ facts: { workItems: ok([
    work('PAY-2', 'Rename Payments Worker Health dashboard to svc-payments-consumer', AFTER),
    work('PAY-3', 'Migrate cert issuer from letsencrypt-staging to acm-prod', AFTER)]) } });
  const by = Object.fromEntries(r.findings.filter((f) => f.rule === 'STEP_CONTRADICTED').map((f) => [f.evidence.key, f.suggestion]));
  assert.deepEqual(by['PAY-2'], { before: 'Payments Worker Health', after: 'svc-payments-consumer', basis: 'rename' });
  assert.deepEqual(by['PAY-3'], { before: 'letsencrypt-staging', after: 'acm-prod', basis: 'rename' });
});

test('must-fail: a rename Done BEFORE the review date does not fire', () => {
  const r = run({ facts: { workItems: ok([work('PAY-4', 'Remove pgbouncer-01 from payments path', BEFORE)]) } });
  assert.ok(!rules(r).includes('STEP_CONTRADICTED'));
  assert.equal(r.verdict, 'TRUSTED');
});

test('must-fail: a token inside an unrelated word does not fire', () => {
  const r = run({ facts: { workItems: ok([work('PAY-5', 'Remove pgbouncer-011 and my-pgbouncer-01 mirrors', AFTER)]) } });
  assert.ok(!rules(r).includes('STEP_CONTRADICTED'));
});

test('must-fail: a Done item without a change verb, or not Done, does not fire', () => {
  const r = run({ facts: { workItems: ok([work('PAY-6', 'Document pgbouncer-01 pool sizes', AFTER), work('PAY-7', 'Remove pgbouncer-01 from path', AFTER, 'indeterminate')]) } });
  assert.ok(!rules(r).includes('STEP_CONTRADICTED'));
});

test('R2 fires for an escalation mention outside the owning team, names the team, and passes people who are in it', () => {
  assert.ok(!rules(run()).includes('ESCALATION_GONE'));
  const r = run({ parsed: withPriya });
  const f = r.findings.filter((x) => x.rule === 'ESCALATION_GONE');
  assert.equal(f.length, 1);
  assert.equal(f[0].evidence.accountId, 'acc-priya');
  assert.equal(f[0].evidence.team, 'SRE On-call');
  assert.equal(r.verdict, 'STALE');
});

test('R3 fires only for unresolved flags dated after the review', () => {
  const flag = (over) => ({ id: 'f1', stepIndex: 2, note: 'host renamed', accountId: 'acc-sakib', at: AFTER, resolved: false, ...over });
  const none = run({ parsed: parsePage(doc(P(T('x')))), flags: [flag({ at: BEFORE }), flag({ id: 'f2', resolved: true })] });
  assert.ok(!rules(none).includes('RESPONDER_FLAG'));
  const hit = run({ flags: [flag()] });
  const f = hit.findings.find((x) => x.rule === 'RESPONDER_FLAG');
  assert.equal(f.evidence.note, 'host renamed');
  assert.equal(f.step.index, 2);
});

test('R4 REVIEW when no page owner is in the owning team; none when one is', () => {
  const gone = run({ facts: { owners: ok([{ accountId: 'acc-left', name: 'Left' }]) } });
  assert.ok(rules(gone).includes('OWNER_GONE'));
  assert.ok(!rules(run()).includes('OWNER_GONE'));
});

test('R5 CHURN at the threshold, not below it, with the top five keys', () => {
  const items = (n) => ok(Array.from({ length: n }, (_, i) => work(`PAY-${100 + i}`, 'Tune alerts', `2026-03-${String(10 + (i % 15)).padStart(2, '0')}T00:00:00.000Z`)));
  assert.ok(!rules(run({ facts: { workItems: items(14) } })).includes('CHURN'));
  const r = run({ facts: { workItems: items(15) } });
  const f = r.findings.find((x) => x.rule === 'CHURN');
  assert.equal(f.evidence.count, 15);
  assert.equal(f.evidence.top.length, 5);
  assert.equal(r.verdict, 'REVIEW');
});

test('R6 AGE REVIEW beyond reviewAgeDays, none inside it', () => {
  const old = { at: '2025-06-01T00:00:00.000Z', source: 'created' };
  const r = run({ reviewed: old });
  assert.equal(r.findings.find((x) => x.rule === 'AGE').evidence.source, 'created');
  assert.ok(!rules(run({ reviewed: { at: '2026-02-01T00:00:00.000Z', source: 'receipt' } })).includes('AGE'));
  assert.ok(rules(run({ reviewed: { at: '2026-02-01T00:00:00.000Z', source: 'receipt' }, config: { reviewAgeDays: 30 } })).includes('AGE'));
});

test('must-fail: an empty team list is UNKNOWN, never TRUSTED', () => {
  const r = run({ facts: { members: people() } });
  assert.equal(r.verdict, 'UNKNOWN');
  assert.ok(r.findings.some((f) => f.rule === 'UNKNOWN' && f.evidence.read === 'atlassianTeamMembers'));
  assert.ok(!rules(r).includes('ESCALATION_GONE'));
});

test('must-fail: empty work items, denied reads and unmapped config are UNKNOWN', () => {
  assert.equal(run({ facts: { workItems: ok([]) } }).verdict, 'UNKNOWN');
  assert.equal(run({ facts: { owners: { status: 'denied', error: 'scope', rows: [] } } }).verdict, 'UNKNOWN');
  const unmapped = run({ facts: { workItems: { status: 'unmapped', rows: [], detail: 'No Jira project is mapped to this space.', fix: 'Map it.' } } });
  assert.equal(unmapped.verdict, 'UNKNOWN');
  assert.equal(unmapped.findings[0].evidence.fix, 'Map it.');
});

test('verdict order: STALE beats UNKNOWN beats REVIEW; labels', () => {
  const stale = run({ facts: { owners: ok([]), workItems: ok([work('PAY-1', 'Remove pgbouncer-01', AFTER)]) } });
  assert.equal(stale.verdict, 'STALE');
  assert.match(verdictLabel(stale), /^STALE \(\d+\)$/);
  const unknownVsReview = run({ facts: { owners: ok([]) }, reviewed: { at: '2025-06-01T00:00:00.000Z', source: 'created' } });
  assert.equal(unknownVsReview.verdict, 'UNKNOWN');
  assert.equal(verdictLabel({ verdict: 'REVIEW' }), 'REVIEW DUE');
});

test('undated Done items and truncated reads surface as UNKNOWN instead of being skipped', () => {
  const undated = run({ facts: { workItems: ok([work('PAY-8', 'Remove pgbouncer-01', null)]) } });
  assert.ok(undated.findings.some((f) => f.rule === 'UNKNOWN' && /no resolution date/.test(f.evidence.detail)));
  const cut = run({ facts: { workItems: ok([work('PAY-9', 'Tune alerts', AFTER)], { truncated: true }) } });
  assert.ok(cut.findings.some((f) => f.rule === 'UNKNOWN' && /stopped at/.test(f.evidence.detail)));
  const cutOld = run({ facts: { workItems: ok([work('PAY-9', 'Tune alerts', BEFORE)], { truncated: true }) } });
  assert.ok(!cutOld.findings.some((f) => f.rule === 'UNKNOWN'));
});

test('dismissed findings leave the verdict but stay listed; UNKNOWN cannot be dismissed', () => {
  const first = run({ parsed: withPriya });
  const id = first.findings.find((f) => f.rule === 'ESCALATION_GONE').id;
  const second = run({ parsed: withPriya, dismissed: new Set([id]) });
  assert.equal(second.verdict, 'TRUSTED');
  assert.equal(second.dismissed[0].id, id);
  const unknown = run({ parsed: withPriya, facts: { members: people() }, dismissed: new Set(first.findings.map((f) => f.id)) });
  assert.equal(unknown.verdict, 'UNKNOWN');
});

test('finding ids are stable across runs and differ per evidence', () => {
  const a = run({ facts: { workItems: ok([work('PAY-1', 'Remove pgbouncer-01', AFTER)]) } });
  const b = run({ facts: { workItems: ok([work('PAY-1', 'Remove pgbouncer-01', AFTER)]) } });
  const c = run({ facts: { workItems: ok([work('PAY-2', 'Remove pgbouncer-01', AFTER)]) } });
  const id = (r) => r.findings.find((f) => f.rule === 'STEP_CONTRADICTED').id;
  assert.equal(id(a), id(b));
  assert.notEqual(id(a), id(c));
});

test('suggestionFor: replace A with B, and annotate when nothing says what replaced it', () => {
  assert.deepEqual(suggestionFor('redis-old', 'Replace redis-old with redis-cluster-2.', 'PAY-1'), { before: 'redis-old', after: 'redis-cluster-2', basis: 'rename' });
  assert.equal(suggestionFor('redis-old', 'Retire redis-old', 'PAY-1').basis, 'annotate');
});

test('suggestionFor: "A -> B" in the summary, and "replace A with B" in the description, rewrite; a vague description does not', () => {
  assert.deepEqual(suggestionFor('pgbouncer-01', 'Pool host pgbouncer-01 -> pgbouncer-02', 'PAY-9'), { before: 'pgbouncer-01', after: 'pgbouncer-02', basis: 'rename' });
  assert.deepEqual(suggestionFor('redis-old', 'Retire redis-old', 'PAY-9', '', 'Cutover done.\n- Replace redis-old with `redis-new`.'), { before: 'redis-old', after: 'redis-new', basis: 'rename' });
  assert.equal(suggestionFor('redis-old', 'Retire redis-old', 'PAY-9', '', 'Replace redis-old with whatever the platform team picks next quarter').basis, 'annotate');
  assert.equal(suggestionFor('redis-old', 'Retire redis-old', 'PAY-9', '', 'Replace redis-other with redis-new').basis, 'annotate');
});

test('R1 passes the work item description to the suggestion and keeps its source on the evidence', () => {
  const r = run({ facts: { workItems: ok([{ ...work('PAY-8', 'Retire pgbouncer-01', AFTER), description: 'Rename pgbouncer-01 to pgbouncer-02 everywhere.', source: 'jira-event' }]) } });
  const f = r.findings.find((x) => x.rule === 'STEP_CONTRADICTED');
  assert.deepEqual(f.suggestion, { before: 'pgbouncer-01', after: 'pgbouncer-02', basis: 'rename' });
  assert.equal(f.evidence.source, 'jira-event');
});

test('must-fail: the replacement name inside "Rename A to B" does not contradict a page that already says B', () => {
  const afterRename = parsePage(doc(H(2, 'Procedure'), OL([T('Watch '), code('svc-payments-consumer'), T('.')])));
  const r = run({ parsed: afterRename, facts: { workItems: ok([work('PAY-2', 'Rename Payments Worker Health dashboard to svc-payments-consumer', AFTER), work('PAY-3', 'Migrate traffic to svc-payments-consumer', AFTER)]) } });
  assert.ok(!rules(r).includes('STEP_CONTRADICTED'));
});

test('an annotated token is not offered a second annotation', () => {
  const annotated = parsePage(doc(H(2, 'Procedure'), OL([T('Drain '), code('pgbouncer-01'), T(' [STALE per PAY-1: update this step].')])));
  const r = run({ parsed: annotated, facts: { workItems: ok([work('PAY-1', 'Remove pgbouncer-01 from payments path', AFTER)]) } });
  const f = r.findings.find((x) => x.rule === 'STEP_CONTRADICTED');
  assert.ok(f, 'still contradicted until a human verifies or dismisses');
  assert.equal(f.suggestion, null);
});
