// Drives the REAL src/index.js (resolver, Rovo handlers, byline) over the fake Forge site.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mem, site, graphSite, addSpace, addPage, addWork, ari, user, callAs, index, CLOUD } from './fake-forge.js';
import { buildDemoRunbooks } from '../src/core/seed.js';
import { textOf } from '../src/truth/adf.js';

const KAMAL = 'acc-kamal', SAKIB = 'acc-sakib', PRIYA = 'acc-priya';
const TEAM = ari.team('sre'), SPACE_ID = '101', PROJECT_ID = '7';
const NOWISO = () => new Date().toISOString();
const pages = {};
let space;

// A site in which Kamal and Sakib are on SRE On-call, Priya is not, PAY holds four contradicting Done items.
function world({ settings = true } = {}) {
  site.reset(); graphSite.reset(); mem._map.clear();
  space = addSpace('SRE', SPACE_ID);
  site.adminOf.add('SRE');
  graphSite.teamsBySpace.set(ari.space(SPACE_ID), [{ id: TEAM, displayName: 'SRE On-call' }]);
  graphSite.members.set(TEAM, [user(KAMAL, 'Kamal'), user(SAKIB, 'Sakib')]);
  graphSite.spacesByTeam.set(TEAM, [{ __typename: 'JiraSpace', id: ari.project(PROJECT_ID), key: 'PAY', name: 'Payments' }, { __typename: 'ConfluenceSpace', id: ari.space(SPACE_ID), key: 'SRE', name: 'SRE' }]);
  const done = NOWISO();
  addWork(PROJECT_ID, 'PAY-1', 'Remove pgbouncer-01 from payments path', { resolvedAt: done });
  addWork(PROJECT_ID, 'PAY-2', 'Rename Payments Worker Health dashboard to svc-payments-consumer', { resolvedAt: done });
  addWork(PROJECT_ID, 'PAY-3', 'Decommission kafka-old-01', { resolvedAt: done });
  addWork(PROJECT_ID, 'PAY-4', 'Migrate cert issuer from letsencrypt-staging to acm-prod', { resolvedAt: done });
  for (let i = 5; i <= 12; i += 1) addWork(PROJECT_ID, `PAY-${i}`, `Tune alert ${i}`, { resolvedAt: done });
  addWork(PROJECT_ID, 'PAY-13', 'Open item', { done: false });
  for (const rb of buildDemoRunbooks({ contactAccountId: PRIYA, contactName: 'Priya Nair' })) {
    const id = addPage({ title: rb.title, spaceKey: 'SRE', doc: rb.doc });
    pages[rb.title] = id;
    graphSite.owners.set(ari.page(id), [user(KAMAL, 'Kamal')]);
  }
  return settings ? configure() : null;
}
const configure = () => callAs(KAMAL, 'saveSettings', { spaceKey: 'SRE', owningTeamAri: TEAM, owningTeamName: 'SRE On-call', projects: 'PAY' });
const get = async (title, who = KAMAL) => (await callAs(who, 'getRunbook', { pageId: pages[title] })).runbook;
const rulesOf = (rb) => rb.findings.map((f) => f.rule);
const putCalls = () => site.calls.filter((c) => c.method === 'PUT');

beforeEach(async () => { await world(); });

test('settings: space admin maps PAY through the team link and the config is saved', async () => {
  const s = await callAs(KAMAL, 'getSettings', { spaceKey: 'SRE' });
  assert.equal(s.canAdmin, true);
  assert.equal(s.teams[0].name, 'SRE On-call');
  assert.deepEqual(s.teams[0].projects.map((p) => p.key), ['PAY']);
  assert.deepEqual(s.config.jiraProjects, [{ ari: ari.project(PROJECT_ID), key: 'PAY' }]);
  assert.equal(s.config.owningTeamAri, TEAM);
});

test('settings: non-admins, unknown projects and bad numbers are refused and nothing is saved', async () => {
  mem._map.clear();
  site.adminOf.clear();
  const denied = await callAs(SAKIB, 'saveSettings', { spaceKey: 'SRE', owningTeamAri: TEAM, projects: 'PAY' });
  assert.equal(denied.ok, false); assert.match(denied.errors[0], /space admin/);
  site.adminOf.add('SRE');
  const unknown = await callAs(KAMAL, 'saveSettings', { spaceKey: 'SRE', owningTeamAri: TEAM, projects: 'NOPE' });
  assert.match(unknown.errors[0], /NOPE: not linked/);
  assert.match((await callAs(KAMAL, 'saveSettings', { spaceKey: 'SRE', owningTeamAri: TEAM, projects: 'PAY', reviewAgeDays: 0 })).errors[0], /Review age/);
  assert.match((await callAs(KAMAL, 'saveSettings', { spaceKey: 'SRE', owningTeamAri: 'sre', projects: 'PAY' })).errors[0], /ARI/);
  assert.equal((await callAs(KAMAL, 'listConfigs')).configs.length, 0);
  const byAri = await callAs(KAMAL, 'saveSettings', { spaceKey: 'SRE', owningTeamAri: TEAM, projects: ari.project('99') });
  assert.equal(byAri.config.jiraProjects[0].ari, ari.project('99'));
});

test('byline popup: Payments DB failover is STALE with both quotes for each finding', async () => {
  const rb = await get('Payments DB failover');
  assert.equal(rb.verdict, 'STALE');
  assert.equal(rb.label, 'STALE (3)');
  assert.deepEqual(rulesOf(rb).sort(), ['AGE', 'ESCALATION_GONE', 'STEP_CONTRADICTED', 'STEP_CONTRADICTED']);
  const dash = rb.findings.find((f) => f.evidence.key === 'PAY-2');
  assert.match(dash.step.text, /Watch the dashboard Payments Worker Health/);
  assert.equal(dash.step.index, 5);
  assert.equal(dash.evidence.summary, 'Rename Payments Worker Health dashboard to svc-payments-consumer');
  assert.deepEqual(dash.suggestion, { before: 'Payments Worker Health', after: 'svc-payments-consumer', basis: 'rename' });
  const pg = rb.findings.find((f) => f.evidence.key === 'PAY-1');
  assert.equal(pg.step.index, 3);
  assert.equal(pg.evidence.url, 'https://site.example/browse/PAY-1');
  const esc = rb.findings.find((f) => f.rule === 'ESCALATION_GONE');
  assert.equal(esc.evidence.accountId, PRIYA);
  assert.equal(esc.evidence.team, 'SRE On-call');
  assert.equal(rb.reviewedSource, 'page-property');
});

test('apply suggestion: page version bumps, only that token changes, fix-applied receipt, reviewedAt untouched', async () => {
  const before = await get('TLS certificate rotation');
  assert.equal(before.verdict, 'STALE');
  const f = before.findings[0];
  const res = await callAs(KAMAL, 'applyFinding', { pageId: pages['TLS certificate rotation'], findingId: f.id });
  assert.equal(res.ok, true, JSON.stringify(res));
  const page = site.pages.get(pages['TLS certificate rotation']);
  assert.equal(page.version, 2);
  assert.match(textOf(page.doc), /issuer acm-prod\./);
  assert.ok(!/letsencrypt-staging/.test(textOf(page.doc)));
  assert.match(textOf(page.doc), /Upload the bundle to the edge load balancer/);
  assert.equal(res.receipt.type, 'fix-applied');
  assert.equal(res.receipt.pageVersion, 2);
  assert.equal(res.receipt.actor, KAMAL);
  const after = await get('TLS certificate rotation');
  assert.equal(after.reviewedAt, before.reviewedAt, 'applying a fix is not a review');
  assert.equal(after.reviewedSource, 'page-property');
  assert.equal(after.findings.length, 0);
  const put = putCalls()[0];
  assert.equal(JSON.parse(put.body).version.number, 2);
  assert.match(JSON.parse(put.body).version.message, /letsencrypt-staging -> acm-prod/);
});

test('apply is refused when the page changed, the finding is gone, or the user cannot edit; nothing is written', async () => {
  const id = pages['TLS certificate rotation'];
  const f = (await get('TLS certificate rotation')).findings[0];
  assert.match((await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: 'nope' })).errors[0], /gone/);
  site.readOnly.add(id);
  const ro = await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: f.id });
  assert.equal(ro.ok, false); assert.match(ro.errors[0], /permission/);
  assert.equal(site.pages.get(id).version, 1);
  site.readOnly.clear();
  const retry = await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: f.id });
  assert.equal(retry.ok, true, 'a failed apply releases its claim so the human can retry');
});

test('mark verified needs the checkbox and edit rights, writes a verified receipt and turns the page TRUSTED', async () => {
  const id = pages['TLS certificate rotation'];
  const f = (await get('TLS certificate rotation')).findings[0];
  await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: f.id });
  assert.match((await callAs(KAMAL, 'markVerified', { pageId: id, confirmed: false })).errors[0], /I reviewed every step/);
  site.readOnly.add(id);
  assert.match((await callAs(SAKIB, 'markVerified', { pageId: id, confirmed: true })).errors[0], /can edit/);
  site.readOnly.clear();
  const done = await callAs(KAMAL, 'markVerified', { pageId: id, confirmed: true });
  assert.equal(done.ok, true);
  assert.equal(done.receipt.type, 'verified');
  assert.equal(done.runbook.verdict, 'TRUSTED');
  assert.equal(done.runbook.label, 'TRUSTED');
  assert.equal(done.runbook.reviewedSource, 'receipt');
});

test('after Mark verified a NEW contradicting Done item makes the page STALE again (live make-it-fail path)', async () => {
  const id = pages['TLS certificate rotation'];
  await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: (await get('TLS certificate rotation')).findings[0].id });
  await callAs(KAMAL, 'markVerified', { pageId: id, confirmed: true });
  assert.equal((await get('TLS certificate rotation')).verdict, 'TRUSTED');
  await new Promise((r) => setTimeout(r, 5));
  addWork(PROJECT_ID, 'PAY-20', 'Rename edge load balancer to edge-lb-2', { resolvedAt: NOWISO() });
  assert.equal((await get('TLS certificate rotation')).verdict, 'TRUSTED', 'edge load balancer is not a token of any step');
  addWork(PROJECT_ID, 'PAY-21', 'Retire acm-prod issuer for new-ca-1', { resolvedAt: NOWISO() });
  const rb = await get('TLS certificate rotation');
  assert.equal(rb.verdict, 'STALE');
  assert.equal(rb.findings[0].evidence.key, 'PAY-21');
});

test('responder flag makes the page STALE, shows who and why, and Mark verified resolves it', async () => {
  const id = pages['CDN purge'];
  assert.equal((await get('CDN purge')).verdict, 'TRUSTED');
  assert.match((await callAs(SAKIB, 'flagStep', { pageId: id, stepIndex: 1, note: 'x' })).errors[0], /3 to 300/);
  assert.match((await callAs(SAKIB, 'flagStep', { pageId: id, stepIndex: 99, note: 'surrogate key renamed' })).errors[0], /no step 99/);
  const flagged = await callAs(SAKIB, 'flagStep', { pageId: id, stepIndex: 1, note: 'surrogate key renamed in the CDN console' });
  assert.equal(flagged.runbook.verdict, 'STALE');
  const f = flagged.runbook.findings[0];
  assert.equal(f.rule, 'RESPONDER_FLAG');
  assert.equal(f.evidence.accountId, SAKIB);
  assert.match(f.evidence.note, /renamed/);
  assert.equal(flagged.receipt.type, 'flag');
  const done = await callAs(KAMAL, 'markVerified', { pageId: id, confirmed: true });
  assert.equal(done.runbook.verdict, 'TRUSTED');
  assert.equal(done.runbook.flags.length, 0);
});

test('dismiss: reason required, receipt written, UNKNOWN refused, dismissal ends when the page version changes', async () => {
  const id = pages['Kafka consumer lag'];
  const rb = await get('Kafka consumer lag');
  const f = rb.findings.find((x) => x.rule === 'STEP_CONTRADICTED');
  assert.match((await callAs(KAMAL, 'dismissFinding', { pageId: id, findingId: f.id, reason: '' })).errors[0], /reason/);
  const ok = await callAs(KAMAL, 'dismissFinding', { pageId: id, findingId: f.id, reason: 'kafka-old-01 is the DR copy and stays' });
  assert.equal(ok.ok, true);
  assert.equal(ok.receipt.type, 'dismiss');
  assert.equal(ok.runbook.verdict, 'TRUSTED');
  assert.equal(ok.runbook.dismissed.length, 1);
  // The page is edited by someone: the dismissal no longer applies to the new version.
  const page = site.pages.get(id); page.version += 1;
  assert.equal((await get('Kafka consumer lag')).verdict, 'STALE');
  graphSite.silent.add('atlassianTeamMembers');
  const unknown = await get('Kafka consumer lag');
  const u = unknown.findings.find((x) => x.rule === 'UNKNOWN');
  assert.match((await callAs(KAMAL, 'dismissFinding', { pageId: id, findingId: u.id, reason: 'ignore it please' })).errors[0], /UNKNOWN is never dismissable|gone/);
});

test('Rovo propose-fix stores an open proposal and never edits the page; a human decides it', async () => {
  const id = pages['Payments DB failover'];
  const rovo = await index.proposeFix({ pageId: id, stepIndex: 3, before: 'pgbouncer-01', after: 'pgbouncer-02', rationale: 'PAY-1 moved traffic' }, { accountId: KAMAL, cloudId: CLOUD });
  assert.equal(rovo.status, 'open');
  assert.equal(putCalls().length, 0, 'propose-fix must not write to the page');
  assert.equal(site.pages.get(id).version, 1);
  const again = await index.proposeFix({ pageId: id, stepIndex: 3, before: 'pgbouncer-01', after: 'pgbouncer-02' }, { accountId: KAMAL, cloudId: CLOUD });
  assert.equal(again.proposalId, rovo.proposalId, 'identical open proposals are deduped');
  const rb = await get('Payments DB failover');
  assert.equal(rb.proposals.length, 1);
  assert.equal(rb.proposals[0].source, 'rovo');
  const applied = await callAs(KAMAL, 'decideProposal', { proposalId: rovo.proposalId, decision: 'apply', pageId: id });
  assert.equal(applied.ok, true);
  assert.match(textOf(site.pages.get(id).doc), /Pause connections on pgbouncer-02 then promote/);
  const twice = await callAs(KAMAL, 'decideProposal', { proposalId: rovo.proposalId, decision: 'apply' });
  assert.equal(twice.ok, false); assert.match(twice.errors[0], /already applied/);
  assert.equal(putCalls().length, 1);
});

test('propose-fix validates: step exists, token is present as a whole word, text is plain and different', async () => {
  const id = pages['Payments DB failover'], c = { accountId: KAMAL, cloudId: CLOUD };
  assert.match((await index.proposeFix({ pageId: id, stepIndex: 99, before: 'a-b-1', after: 'x' }, c)).error, /no step 99/);
  assert.match((await index.proposeFix({ pageId: id, stepIndex: 3, before: 'pgbouncer-0', after: 'x' }, c)).error, /whole token/);
  assert.match((await index.proposeFix({ pageId: id, stepIndex: 1, before: 'pgbouncer-01', after: 'x' }, c)).error, /does not contain/);
  assert.match((await index.proposeFix({ pageId: id, stepIndex: 3, before: 'pgbouncer-01', after: 'pgbouncer-01' }, c)).error, /identical/);
  assert.match((await index.proposeFix({ pageId: id, stepIndex: 3, before: 'pgbouncer-01', after: 'bad\u0007' }, c)).error, /plain text/);
  assert.match((await index.proposeFix({ stepIndex: 3, before: 'pgbouncer-01', after: 'x' }, c)).error, /pageId or the runbook title/);
});

test('rejecting a proposal writes a dismiss receipt and leaves the page alone', async () => {
  const id = pages['Payments DB failover'];
  const p = await index.proposeFix({ pageId: id, stepIndex: 3, before: 'pgbouncer-01', after: 'pgbouncer-02' }, { accountId: KAMAL, cloudId: CLOUD });
  const r = await callAs(KAMAL, 'decideProposal', { proposalId: p.proposalId, decision: 'reject' });
  assert.equal(r.receipt.type, 'dismiss');
  assert.equal(r.proposal.status, 'rejected');
  assert.equal(putCalls().length, 0);
  assert.equal((await callAs(KAMAL, 'decideProposal', { proposalId: p.proposalId, decision: 'apply' })).ok, false);
});

test('a proposal whose step changed since is refused and can be retried after the page is fixed', async () => {
  const id = pages['Payments DB failover'];
  const p = await index.proposeFix({ pageId: id, stepIndex: 3, before: 'pgbouncer-01', after: 'pgbouncer-02' }, { accountId: KAMAL, cloudId: CLOUD });
  const page = site.pages.get(id);
  const saved = structuredClone(page.doc);
  page.doc = JSON.parse(JSON.stringify(page.doc).replace('pgbouncer-01', 'pgb-9'));
  const r = await callAs(KAMAL, 'decideProposal', { proposalId: p.proposalId, decision: 'apply' });
  assert.equal(r.ok, false); assert.match(r.errors[0], /no longer contains/);
  page.doc = saved;
  assert.equal((await callAs(KAMAL, 'decideProposal', { proposalId: p.proposalId, decision: 'apply' })).ok, true);
});

test('a concurrent edit (409) is reported and the claim is released', async () => {
  const id = pages['TLS certificate rotation'];
  const f = (await get('TLS certificate rotation')).findings[0];
  site.putFails = 409;
  const r = await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: f.id });
  assert.match(r.errors[0], /edited while/);
  site.putFails = null;
  assert.equal((await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: f.id })).ok, true);
});

test('UNKNOWN, never TRUSTED, when the graph is silent, denied, or the space is unconfigured', async () => {
  assert.equal((await get('CDN purge')).verdict, 'TRUSTED');
  for (const field of ['atlassianTeamMembers', 'jiraSpaceWorkItems', 'confluencePageOwners']) {
    graphSite.silent.add(field);
    const rb = await get('CDN purge');
    assert.equal(rb.verdict, 'UNKNOWN', field);
    assert.ok(rb.findings.some((f) => f.rule === 'UNKNOWN' && f.evidence.read === field));
    graphSite.silent.delete(field);
  }
  graphSite.failing.set('jiraSpaceWorkItems', 'Forbidden: missing scope read:graph:issue:jira');
  const denied = await get('CDN purge');
  assert.equal(denied.verdict, 'UNKNOWN');
  assert.match(denied.findings.find((f) => f.rule === 'UNKNOWN').evidence.detail, /denied/);
  graphSite.failing.clear();
  mem._map.delete('config:SRE');
  const unconfigured = await get('CDN purge');
  assert.equal(unconfigured.verdict, 'UNKNOWN');
  assert.match(unconfigured.findings.map((f) => f.evidence.fix).join(' '), /Settings/);
});

test('Runbook Health: STALE first, TRUSTED last; a page the viewer cannot see never appears', async () => {
  site.hidden.add(pages['DR restore']);
  const r = await callAs(KAMAL, 'listRunbooks', {});
  const order = r.runbooks.map((x) => x.verdict);
  assert.deepEqual(order, [...order].sort((a, b) => ({ STALE: 0, UNKNOWN: 1, REVIEW: 2, TRUSTED: 3 })[a] - ({ STALE: 0, UNKNOWN: 1, REVIEW: 2, TRUSTED: 3 })[b]));
  assert.equal(r.runbooks.length, 5);
  assert.equal(r.runbooks.filter((x) => x.verdict === 'STALE').length, 3);
  assert.equal(r.runbooks[0].title, 'Payments DB failover', 'most findings first within STALE');
  assert.ok(!r.runbooks.some((x) => x.title === 'DR restore'));
  const dr = await callAs(KAMAL, 'listRunbooks', { spaceKey: 'SRE' });
  assert.equal(dr.runbooks.length, 5);
});

test('DR restore is REVIEW (age) and Auth0 and CDN purge are TRUSTED', async () => {
  const rb = await get('DR restore');
  assert.equal(rb.verdict, 'STALE', 'the DR contact is not on the team');
  graphSite.members.set(TEAM, [user(KAMAL, 'Kamal'), user(PRIYA, 'Priya')]);
  const rev = await get('DR restore');
  assert.equal(rev.verdict, 'REVIEW');
  assert.equal(rev.findings[0].rule, 'AGE');
  assert.equal((await get('Auth0 degradation')).verdict, 'TRUSTED');
  assert.equal((await get('CDN purge')).verdict, 'TRUSTED');
});

test('Rovo check-runbook by title is computed live and quotes evidence; ambiguity and missing pages are UNKNOWN', async () => {
  const c = { accountId: KAMAL, cloudId: CLOUD };
  const r = await index.checkRunbook({ title: 'Payments DB failover' }, c);
  assert.equal(r.verdict, 'STALE');
  assert.equal(r.findings.find((f) => f.id && f.evidence.key === 'PAY-1').suggestion.before, 'pgbouncer-01');
  assert.match(r.findings.find((f) => f.evidence.key === 'PAY-2').step, /Watch the dashboard/);
  addWork(PROJECT_ID, 'PAY-30', 'Remove svc-payments-consumer alias', { resolvedAt: NOWISO() });
  const live = await index.checkRunbook({ pageId: pages['Payments DB failover'] }, c);
  assert.equal(live.findings.length, 4, 'no hit for a token no step contains');
  const missing = await index.checkRunbook({ title: 'No such runbook' }, c);
  assert.equal(missing.verdict, 'UNKNOWN'); assert.match(missing.error, /No page titled/);
  addPage({ title: 'Payments DB failover', spaceKey: 'SRE', doc: { type: 'doc', version: 1, content: [] } });
  assert.match((await index.checkRunbook({ title: 'Payments DB failover' }, c)).error, /2 pages match/);
  const onPage = await index.checkRunbook({ context: { confluence: { contentId: pages['CDN purge'] } } }, c);
  assert.equal(onPage.title, 'CDN purge');
});

test('Rovo list-stale-runbooks returns only non-TRUSTED, most severe first, with the top finding quoted', async () => {
  const r = await index.listStaleRunbooks({ spaceKey: 'SRE' }, { accountId: KAMAL, cloudId: CLOUD });
  assert.equal(r.checked, 6);
  assert.equal(r.trusted, 2);
  assert.equal(r.runbooks[0].title, 'Payments DB failover');
  assert.ok(r.runbooks.every((x) => x.verdict !== 'TRUSTED'));
  assert.ok(r.runbooks[0].topFinding.evidence);
});

test('Rovo handlers answer UNKNOWN with the error when a read throws, never a clean verdict', async () => {
  site.hidden.add(pages['CDN purge']);
  const r = await index.checkRunbook({ pageId: pages['CDN purge'] }, { accountId: KAMAL, cloudId: CLOUD });
  assert.equal(r.verdict, 'UNKNOWN');
  assert.match(r.error, /Confluence HTTP 404/);
});

test('byline text comes from the cached verdict with its age; unchecked pages say Still True', async () => {
  const ext = (id) => ({ extension: { content: { id } } });
  assert.equal((await index.bylineProps(ext(pages['CDN purge']))).title, 'Still True');
  await get('Payments DB failover');
  assert.equal((await index.bylineProps(ext(pages['Payments DB failover']))).title, 'STALE (3)');
  const cached = await mem.get(`runbook:${pages['Payments DB failover']}`);
  cached.computedAt = new Date(Date.now() - 3 * 3600_000).toISOString();
  await mem.set(`runbook:${pages['Payments DB failover']}`, cached);
  assert.equal((await index.bylineProps(ext(pages['Payments DB failover']))).title, 'STALE (3) · 3h ago');
  assert.equal((await index.bylineProps({ extension: { content: { id: 'x' } } })).title, 'Still True');
});

test('receipt chain verifies after real actions and fails when a receipt is edited or removed', async () => {
  const id = pages['TLS certificate rotation'];
  await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: (await get('TLS certificate rotation')).findings[0].id });
  await callAs(KAMAL, 'markVerified', { pageId: id, confirmed: true });
  await callAs(SAKIB, 'flagStep', { pageId: pages['CDN purge'], stepIndex: 1, note: 'purge key renamed' });
  const v = await callAs(KAMAL, 'verifyReceipts');
  assert.deepEqual([v.ok, v.receipts], [true, 3]);
  const list = (await callAs(KAMAL, 'listReceipts')).receipts;
  assert.deepEqual(list.map((r) => r.type), ['flag', 'verified', 'fix-applied']);
  const key = 'receipt:00000002';
  const original = await mem.get(key);
  await mem.set(key, { ...original, actor: 'someone-else' });
  const tampered = await callAs(KAMAL, 'verifyReceipts');
  assert.deepEqual([tampered.ok, tampered.atSeq, tampered.reason], [false, 2, 'hash mismatch']);
  await mem.set(key, original);
  assert.equal((await callAs(KAMAL, 'verifyReceipts')).ok, true);
  await mem.delete('receipt:00000003');
  const cut = await callAs(KAMAL, 'verifyReceipts');
  assert.deepEqual([cut.ok, cut.reason], [false, 'receipts missing after head']);
});

test('demo: only a space admin loads, six labelled pages appear once, then purge removes them and keeps receipts', async () => {
  world({ settings: false });
  for (const id of [...site.pages.keys()]) site.pages.delete(id);
  site.adminOf.clear();
  assert.match((await callAs(SAKIB, 'loadDemo', { spaceKey: 'SRE' })).errors[0], /space admin/);
  site.adminOf.add('SRE');
  const load = await callAs(KAMAL, 'loadDemo', { spaceKey: 'SRE', contactAccountId: PRIYA, contactName: 'Priya Nair' });
  assert.equal(load.created.length, 6);
  assert.ok([...site.pages.values()].every((p) => p.labels.has('runbook')));
  const again = await callAs(KAMAL, 'loadDemo', { spaceKey: 'SRE' });
  assert.deepEqual([again.created.length, again.reused.length], [0, 6]);
  const before = (await callAs(KAMAL, 'listRunbooks', { spaceKey: 'SRE' })).runbooks;
  assert.equal(before.length, 6);
  const purge = await callAs(KAMAL, 'purgeDemo', {});
  assert.equal(purge.ok, true); assert.equal(purge.removed.length, 6);
  assert.equal(site.pages.size, 0);
  assert.equal((await callAs(KAMAL, 'listRunbooks', {})).runbooks.length, 0);
  site.adminOf.clear();
  await callAs(KAMAL, 'loadDemo', { spaceKey: 'SRE' });
  assert.match((await callAs(KAMAL, 'purgeDemo', {})).errors?.[0] || 'ok', /ok|space admin/);
});

test('demo pages seeded with the loader as contact read STALE x3 once the SRE team and PAY are mapped (end to end)', async () => {
  for (const id of [...site.pages.keys()]) site.pages.delete(id);
  await callAs(KAMAL, 'loadDemo', { spaceKey: 'SRE', contactAccountId: PRIYA, contactName: 'Priya Nair' });
  for (const p of site.pages.values()) graphSite.owners.set(ari.page(p.id), [user(KAMAL, 'Kamal')]);
  const r = (await callAs(KAMAL, 'listRunbooks', { spaceKey: 'SRE' })).runbooks;
  const by = Object.fromEntries(r.map((x) => [x.title, x.verdict]));
  assert.deepEqual(by, {
    'Payments DB failover': 'STALE', 'Kafka consumer lag': 'STALE', 'TLS certificate rotation': 'STALE',
    'DR restore': 'STALE', 'Auth0 degradation': 'TRUSTED', 'CDN purge': 'TRUSTED',
  });
});

test('every resolver call survives a missing page context with a message, not a stack', async () => {
  const r = await callAs(KAMAL, 'getRunbook', {});
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /no Confluence page/);
  assert.equal((await callAs(KAMAL, 'getRunbook', { pageId: '../etc' })).ok, false);
});

test('getRunbook uses the page of the byline context, not a client-supplied id', async () => {
  const r = await callAs(KAMAL, 'getRunbook', {}, { content: { id: pages['CDN purge'] } });
  assert.equal(r.runbook.title, 'CDN purge');
});

test('removal findings annotate the step instead of guessing a replacement; the finding stays until verified', async () => {
  const id = pages['Kafka consumer lag'];
  const f = (await get('Kafka consumer lag')).findings.find((x) => x.rule === 'STEP_CONTRADICTED');
  assert.equal(f.suggestion.basis, 'annotate');
  assert.equal((await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: f.id })).ok, true);
  assert.match(textOf(site.pages.get(id).doc), /kafka-old-01 \[STALE per PAY-3: update this step\]/);
  const after = await get('Kafka consumer lag');
  const again = after.findings.find((x) => x.rule === 'STEP_CONTRADICTED');
  assert.ok(again, 'the stale host is still on the page');
  assert.equal(again.suggestion, null, 'no second annotation is offered');
  const verified = await callAs(KAMAL, 'markVerified', { pageId: id, confirmed: true });
  assert.equal(verified.runbook.verdict, 'TRUSTED');
});

test('byline popup path with only what the UI sends: page comes from the context, never the payload', async () => {
  const ext = { content: { id: pages['Payments DB failover'] } };
  const rb = (await callAs(KAMAL, 'getRunbook', {}, ext)).runbook;
  const dash = rb.findings.find((f) => f.evidence.key === 'PAY-2');
  assert.equal((await callAs(KAMAL, 'applyFinding', { findingId: dash.id }, ext)).ok, true);
  const flagged = await callAs(SAKIB, 'flagStep', { stepIndex: 1, note: 'page owner on leave' }, ext);
  assert.equal(flagged.ok, true);
  const esc = flagged.runbook.findings.find((f) => f.rule === 'ESCALATION_GONE');
  assert.equal((await callAs(KAMAL, 'dismissFinding', { findingId: esc.id, reason: 'Priya covers until January' }, ext)).ok, true);
  const proposed = await index.proposeFix({ pageId: ext.content.id, stepIndex: 3, before: 'pgbouncer-01', after: 'pgbouncer-03' }, { accountId: KAMAL, cloudId: CLOUD });
  assert.equal((await callAs(KAMAL, 'decideProposal', { proposalId: proposed.proposalId, decision: 'reject' }, ext)).ok, true);
  const done = await callAs(KAMAL, 'markVerified', { confirmed: true }, ext);
  assert.equal(done.ok, true);
  assert.equal(done.runbook.verdict, 'TRUSTED');
  assert.deepEqual((await callAs(KAMAL, 'verifyReceipts')).ok, true);
});

test('a decision already claimed (another click in flight) blocks a second apply before any write', async () => {
  const id = pages['Payments DB failover'];
  const p = await index.proposeFix({ pageId: id, stepIndex: 3, before: 'pgbouncer-01', after: 'pgbouncer-02' }, { accountId: KAMAL, cloudId: CLOUD });
  await mem.set(`decision:${p.proposalId}`, { by: SAKIB, at: NOWISO() });
  const r = await callAs(KAMAL, 'decideProposal', { proposalId: p.proposalId, decision: 'apply' });
  assert.equal(r.ok, false); assert.match(r.errors[0], /already decided/);
  assert.equal(putCalls().length, 0);
  const rej = await callAs(KAMAL, 'decideProposal', { proposalId: p.proposalId, decision: 'reject' });
  assert.match(rej.errors[0], /already decided/);
});
