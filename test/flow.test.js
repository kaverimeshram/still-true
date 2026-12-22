// Drives the REAL src/index.js (resolver, Rovo handlers, byline) over the fake Forge site.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mem, site, graphSite, jiraSite, setIssue, addSpace, addPage, addWork, ari, user, callAs, index, CLOUD } from './fake-forge.js';
import { buildDemoRunbooks } from '../src/core/seed.js';
import { textOf } from '../src/truth/adf.js';

const KAMAL = 'acc-kamal', SAKIB = 'acc-sakib', PRIYA = 'acc-priya';
const TEAM = ari.team('sre'), SPACE_ID = '101', PROJECT_ID = '7';
const NOWISO = () => new Date().toISOString();
const pages = {};
let space;

// A site in which Kamal and Sakib are on SRE On-call, Priya is not, PAY holds four contradicting Done items.
function world({ settings = true } = {}) {
  site.reset(); graphSite.reset(); jiraSite.reset(); mem._map.clear();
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
  assert.equal(after.verdict, 'TRUSTED', 're-check after the rewrite returns TRUSTED');
  const put = putCalls()[0];
  assert.equal(JSON.parse(put.body).version.number, 2);
  assert.match(JSON.parse(put.body).version.message, /letsencrypt-staging -> acm-prod/);
});

test('apply suggestion on a dashboard rename rewrites the multi-word name; that evidence leaves the findings and the others stay', async () => {
  const id = pages['Payments DB failover'];
  const f = (await get('Payments DB failover')).findings.find((x) => x.evidence.key === 'PAY-2');
  assert.equal((await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: f.id })).ok, true);
  const text = textOf(site.pages.get(id).doc);
  assert.match(text, /Watch the dashboard svc-payments-consumer/);
  assert.ok(!/Payments Worker Health/.test(text));
  const after = await get('Payments DB failover');
  assert.ok(!after.findings.some((x) => x.evidence.key === 'PAY-2'));
  assert.ok(after.findings.some((x) => x.evidence.key === 'PAY-1'));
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

// --- Set up demo: one click, no ids, no Jira project, no team ---------------------------------
const VERDICTS = { 'Payments DB failover': 'STALE', 'Kafka consumer lag': 'STALE', 'TLS certificate rotation': 'STALE', 'DR restore': 'STALE', 'Auth0 degradation': 'TRUSTED', 'CDN purge': 'TRUSTED' };
const bare = () => { site.reset(); graphSite.reset(); mem._map.clear(); };
const runbooksOf = async () => Object.fromEntries((await callAs(KAMAL, 'listRunbooks', {})).runbooks.map((x) => [x.title, x]));

test('demo: on a bare site one click creates the SRE space, six labelled pages and the dataset, and reads them without any graph call', async () => {
  bare();
  const r = await callAs(KAMAL, 'setupDemo', {});
  assert.deepEqual([r.ok, r.source, r.space, r.createdSpace, r.created.length, r.reused.length, r.project, r.team], [true, 'demo', 'SRE', true, 6, 0, 'PAY', 'SRE On-call (demo data)']);
  assert.match(r.reason, /No team is linked/);
  graphSite.calls.length = 0;
  assert.ok(site.spaces.has('SRE'));
  assert.equal(site.pages.size, 6);
  assert.ok([...site.pages.values()].every((p) => p.labels.has('runbook')));
  const list = await runbooksOf();
  assert.deepEqual(Object.fromEntries(Object.entries(list).map(([t, x]) => [t, x.verdict])), VERDICTS);
  assert.ok(Object.values(list).every((x) => x.demo === true && x.projects.join() === 'PAY (demo data)'));
  assert.equal(graphSite.calls.length, 0, 'demo mode must not touch Teamwork Graph');
  const pay = (await callAs(KAMAL, 'getRunbook', { pageId: list['Payments DB failover'].pageId })).runbook;
  assert.equal(pay.label, 'STALE (3)');
  const rename = pay.findings.find((f) => f.evidence.key === 'PAY-2');
  assert.equal(rename.evidence.summary, 'Rename Payments Worker Health dashboard to svc-payments-consumer');
  assert.deepEqual(rename.suggestion, { before: 'Payments Worker Health', after: 'svc-payments-consumer', basis: 'rename' });
  const esc = pay.findings.find((f) => f.rule === 'ESCALATION_GONE');
  assert.equal(esc.evidence.accountId, KAMAL);
  assert.equal(esc.evidence.team, 'SRE On-call (demo data)');
  assert.equal(esc.evidence.source, 'demo');
  assert.equal(rename.evidence.source, 'demo');
  assert.equal(pay.dataSource, 'demo');
});

test('live first: where a team linked to the space owns a readable PAY project, Set up reads live Jira and Teams data and stores no dataset', async () => {
  await world({ settings: false });
  const r = await callAs(KAMAL, 'setupDemo', {});
  assert.deepEqual([r.ok, r.source, r.project, r.team, r.reason], [true, 'live', 'PAY', 'SRE On-call', undefined]);
  assert.equal(mem._map.has('demo:data'), false);
  const cfg = (await callAs(KAMAL, 'getSettings', { spaceKey: 'SRE' })).config;
  assert.equal(cfg.demo, undefined);
  assert.deepEqual(cfg.jiraProjects, [{ ari: ari.project(PROJECT_ID), key: 'PAY' }]);
  const rb = await get('Payments DB failover');
  assert.equal(rb.demo, false);
  assert.equal(rb.dataSource, 'graph');
  assert.equal(rb.verdict, 'STALE');
  const dash = rb.findings.find((f) => f.evidence.key === 'PAY-2');
  assert.equal(dash.evidence.source, 'graph');
  assert.equal(rb.findings.find((f) => f.rule === 'ESCALATION_GONE').evidence.source, 'graph');
});

test('live first: a linked team whose PAY project answers no work items falls back to the stored dataset and says why', async () => {
  await world({ settings: false });
  graphSite.projects.get(ari.project(PROJECT_ID)).items.length = 0;
  const r = await callAs(KAMAL, 'setupDemo', {});
  assert.deepEqual([r.ok, r.source], [true, 'demo']);
  assert.match(r.reason, /readable PAY project/);
  assert.equal((await get('Payments DB failover')).demo, true);
});

test('demo: pages the search index has not caught up with are listed at once, and a second Set up does not duplicate them', async () => {
  bare();
  site.indexLag = true;
  await callAs(KAMAL, 'setupDemo', {});
  assert.equal((await callAs(KAMAL, 'setupDemo', {})).reused.length, 6);
  assert.equal(site.pages.size, 6);
  const list = await runbooksOf();
  assert.deepEqual(Object.fromEntries(Object.entries(list).map(([t, x]) => [t, x.verdict])), VERDICTS);
  site.pages.delete(list['CDN purge'].pageId);
  assert.equal((await callAs(KAMAL, 'listRunbooks', {})).runbooks.length, 5, 'a demo page deleted by hand drops out instead of reading UNKNOWN');
});

test('demo: the same pages read the same verdicts and rules on live Jira and Teams data as on the demo dataset', async () => {
  const rulesByTitle = async () => Object.fromEntries(Object.entries(await runbooksOf()).map(([t, x]) => [t, x.findings.map((f) => f.rule).sort().join()]));
  await world();
  const live = await rulesByTitle();
  assert.ok(graphSite.calls.length > 0);
  bare();
  await callAs(KAMAL, 'setupDemo', {});
  assert.deepEqual(await rulesByTitle(), live);
});

test('demo: apply suggestion, receipt and the byline work on demo data exactly as on live data', async () => {
  bare();
  await callAs(KAMAL, 'setupDemo', {});
  const tls = (await runbooksOf())['TLS certificate rotation'];
  const rb = (await callAs(KAMAL, 'getRunbook', {}, { content: { id: tls.pageId } })).runbook;
  assert.equal(rb.demo, true);
  assert.equal(rb.findings[0].evidence.key, 'PAY-4');
  const applied = await callAs(KAMAL, 'applyFinding', { findingId: rb.findings[0].id }, { content: { id: tls.pageId } });
  assert.equal(applied.ok, true, JSON.stringify(applied));
  assert.match(textOf(site.pages.get(tls.pageId).doc), /issuer acm-prod\./);
  assert.equal((await callAs(KAMAL, 'getRunbook', { pageId: tls.pageId })).runbook.verdict, 'TRUSTED');
  const rovo = await index.checkRunbook({ title: 'Kafka consumer lag' }, { accountId: KAMAL, cloudId: CLOUD });
  assert.equal(rovo.verdict, 'STALE');
  assert.match(rovo.dataSource, /Labelled demo dataset/);
  assert.equal(rovo.findings[0].evidence.key, 'PAY-3');
  const bylineTitle = (await index.bylineProps({ extension: { content: { id: tls.pageId } } })).title;
  assert.match(bylineTitle, /^TRUSTED/);
});

test('demo: running it twice reuses the pages; Reset removes pages and dataset and restores the settings the space had before', async () => {
  await world();
  graphSite.silent.add('spacesByAtlassianTeam');
  const live = await callAs(KAMAL, 'listConfigs');
  const first = await callAs(KAMAL, 'setupDemo', {});
  assert.deepEqual([first.ok, first.createdSpace, first.created.length, first.reused.length], [true, false, 0, 6]);
  const second = await callAs(KAMAL, 'setupDemo', {});
  assert.equal(second.reused.length, 6);
  assert.equal((await callAs(KAMAL, 'getSettings', { spaceKey: 'SRE' })).config.demo, true);
  assert.equal((await callAs(KAMAL, 'purgeDemo', {})).ok, true);
  const back = (await callAs(KAMAL, 'getSettings', { spaceKey: 'SRE' })).config;
  assert.equal(back.demo, undefined);
  assert.equal(back.owningTeamAri, TEAM);
  assert.deepEqual(back.jiraProjects, live.configs[0].jiraProjects);
  assert.equal(mem._map.has('demo:data'), false);
  const rb = await get('Payments DB failover');
  assert.equal(rb.demo, false, 'after Reset the space reads live Teamwork Graph data again');
  assert.equal(rb.verdict, 'STALE');
});

test('demo: Reset deletes the pages Set up created, drops the demo config and keeps receipts', async () => {
  bare();
  await callAs(KAMAL, 'setupDemo', {});
  const tls = (await runbooksOf())['TLS certificate rotation'];
  await callAs(KAMAL, 'applyFinding', { pageId: tls.pageId, findingId: tls.findings[0].id });
  const purge = await callAs(KAMAL, 'purgeDemo', {});
  assert.deepEqual([purge.ok, purge.removed.length, site.pages.size], [true, 6, 0]);
  assert.equal((await callAs(KAMAL, 'listConfigs')).configs.length, 0);
  assert.equal((await callAs(KAMAL, 'verifyReceipts')).receipts, 1);
  const again = await callAs(KAMAL, 'setupDemo', {});
  assert.deepEqual([again.created.length, again.createdSpace], [6, false]);
});

test('demo: refused for a non-admin of an existing SRE space and when the space cannot be created; nothing is written', async () => {
  await world({ settings: false });
  site.adminOf.clear();
  assert.match((await callAs(SAKIB, 'setupDemo', {})).errors[0], /space admin of SRE/);
  assert.equal(mem._map.has('demo:data'), false);
  bare();
  site.createSpaceFails = 403;
  const r = await callAs(KAMAL, 'setupDemo', {});
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /403/);
  assert.equal(site.pages.size, 0);
  assert.equal(mem._map.size, 0);
});

test('demo: only a space admin can Reset', async () => {
  bare();
  await callAs(KAMAL, 'setupDemo', {});
  site.adminOf.clear();
  assert.match((await callAs(SAKIB, 'purgeDemo', {})).errors[0], /space admin of SRE/);
  assert.equal(site.pages.size, 6);
  assert.equal(mem._map.has('demo:data'), true);
});

test('demo: saving real settings switches the space to live reads; a lost dataset reads UNKNOWN, never TRUSTED', async () => {
  await world({ settings: false });
  graphSite.silent.add('spacesByAtlassianTeam');
  await callAs(KAMAL, 'setupDemo', {});
  mem._map.delete('demo:data');
  const lost = await runbooksOf();
  assert.ok(Object.values(lost).every((x) => x.verdict === 'UNKNOWN' && /demo dataset is missing/.test(x.findings[0].evidence.detail)));
  await callAs(KAMAL, 'setupDemo', {});
  graphSite.calls.length = 0;
  graphSite.silent.delete('spacesByAtlassianTeam');
  assert.equal((await configure()).ok, true);
  const live = await runbooksOf();
  assert.ok(graphSite.calls.length > 0);
  assert.ok(Object.values(live).every((x) => x.demo === false));
  assert.equal((await callAs(KAMAL, 'getSettings', { spaceKey: 'SRE' })).config.demo, undefined);
});

test('demo: the Rovo list action counts four STALE of six on a freshly set up site', async () => {
  bare();
  await callAs(KAMAL, 'setupDemo', {});
  const stale = await index.listStaleRunbooks({}, { accountId: KAMAL, cloudId: CLOUD });
  assert.equal(stale.checked, 6);
  assert.equal(stale.runbooks.length, 4);
  assert.deepEqual(stale.runbooks.map((r) => r.verdict), ['STALE', 'STALE', 'STALE', 'STALE']);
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


// --- Jira Done trigger ---------------------------------------------------------
const DONE_EVENT = (key) => ({ issue: { key, id: '1' }, changelog: { items: [{ field: 'status', fromString: 'In Progress', toString: 'Done' }] } });
const onDone = (key) => index.onJiraIssueUpdated(DONE_EVENT(key));
const commentText = (c) => JSON.stringify(c.body);

test('Jira Done: one comment names the runbook, the step and the page link, and the item reaches the byline as a Jira event', async () => {
  setIssue('PAY-40', 'Replace pgbouncer-01 with pgbouncer-02');
  const r = await onDone('PAY-40');
  assert.deepEqual([r.commented, r.steps], [true, 1]);
  assert.equal(jiraSite.comments.length, 1);
  const c = jiraSite.comments[0];
  assert.equal(c.key, 'PAY-40');
  const text = commentText(c);
  assert.match(text, /Payments DB failover/);
  assert.match(text, /Step 3/);
  assert.ok(text.includes(`https://site.example/wiki/spaces/SRE/pages/${pages['Payments DB failover']}`));
  assert.match(text, /Fix: change it to pgbouncer-02/);
  const rb = await get('Payments DB failover');
  const f = rb.findings.find((x) => x.evidence.key === 'PAY-40');
  assert.equal(f.evidence.source, 'jira-event');
  assert.deepEqual(f.suggestion, { before: 'pgbouncer-01', after: 'pgbouncer-02', basis: 'rename' });
});

test('Jira Done: the same transition delivered again, or the item reopened and closed again, posts no second comment', async () => {
  setIssue('PAY-41', 'Replace pgbouncer-01 with pgbouncer-02');
  await onDone('PAY-41');
  const again = await onDone('PAY-41');
  assert.deepEqual([again.commented, again.reason], [false, 'already commented']);
  setIssue('PAY-41', 'Replace pgbouncer-01 with pgbouncer-02', { category: 'indeterminate', status: 'In Progress' });
  assert.equal((await onDone('PAY-41')).skipped, 'PAY-41 is not Done');
  setIssue('PAY-41', 'Replace pgbouncer-01 with pgbouncer-02');
  await onDone('PAY-41');
  assert.equal(jiraSite.comments.length, 1);
});

test('Jira Done: no comment for a non-status update, an item that is not Done, an item without a change, or a change no step names', async () => {
  setIssue('PAY-42', 'Replace pgbouncer-01 with pgbouncer-02', { category: 'indeterminate', status: 'In Progress' });
  assert.equal((await onDone('PAY-42')).skipped, 'PAY-42 is not Done');
  assert.equal((await index.onJiraIssueUpdated({ issue: { key: 'PAY-42' }, changelog: { items: [{ field: 'summary' }] } })).skipped, 'not a status change');
  setIssue('PAY-43', 'Document pgbouncer-01 pool sizes');
  assert.equal((await onDone('PAY-43')).reason, 'the summary names no change');
  setIssue('PAY-44', 'Retire memcached-prod-9');
  assert.equal((await onDone('PAY-44')).reason, 'no runbook step names it');
  assert.equal(jiraSite.comments.length, 0);
});

test('Jira Done: an item finished before the runbook was last reviewed does not make it wrong', async () => {
  setIssue('PAY-45', 'Replace pgbouncer-01 with pgbouncer-02', { resolved: '2020-01-01T00:00:00.000Z' });
  assert.equal((await onDone('PAY-45')).reason, 'no runbook step names it');
  assert.equal(jiraSite.comments.length, 0);
});

test('Jira Done: a failed comment is retried on the next delivery instead of being swallowed by the dedupe claim', async () => {
  setIssue('PAY-46', 'Replace pgbouncer-01 with pgbouncer-02');
  jiraSite.commentFails = 1;
  await assert.rejects(onDone('PAY-46'), /Jira HTTP 500/);
  assert.equal(jiraSite.comments.length, 0);
  assert.equal((await onDone('PAY-46')).commented, true);
  assert.equal(jiraSite.comments.length, 1);
});

test('Jira Done: the replacement named in the description reaches the comment and the Apply suggestion, which rewrites the page', async () => {
  const description = { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Pool moved.' }] }, { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Replace pgbouncer-01 with `pgbouncer-07`.' }] }] }] }] };
  setIssue('PAY-47', 'Retire pgbouncer-01', { description });
  await onDone('PAY-47');
  assert.match(commentText(jiraSite.comments[0]), /Fix: change it to pgbouncer-07/);
  const id = pages['Payments DB failover'];
  const f = (await get('Payments DB failover')).findings.find((x) => x.evidence.key === 'PAY-47');
  assert.equal(f.suggestion.basis, 'rename');
  assert.equal((await callAs(KAMAL, 'applyFinding', { pageId: id, findingId: f.id })).ok, true);
  assert.match(textOf(site.pages.get(id).doc), /pgbouncer-07/);
  assert.ok(!(await get('Payments DB failover')).findings.some((x) => x.evidence.key === 'PAY-47'));
});

test('Jira Done: an item of a project this space does not map is saved but never shown on its runbooks', async () => {
  setIssue('OPS-9', 'Replace pgbouncer-01 with pgbouncer-02');
  await onDone('OPS-9');
  assert.ok(!(await get('Payments DB failover')).findings.some((x) => x.evidence.key === 'OPS-9'));
});

test('Jira Done: a work item the graph already returns is counted once, not again from its event copy', async () => {
  for (const k of ['PAY-49', 'PAY-50']) { addWork(PROJECT_ID, k, `Tune ${k}`, { resolvedAt: NOWISO() }); setIssue(k, `Tune ${k}`); await onDone(k); }
  const rb = await get('Payments DB failover');
  assert.ok(!rulesOf(rb).includes('CHURN'), '12 + 2 graph items stay under the churn limit of 15');
});
