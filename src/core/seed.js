// Labelled demo data for "Set up demo": six runbook pages with a Last reviewed
// page property months back, plus the demo dataset (a PAY project with the 30
// work items of seed/jira-plan.mjs and an SRE On-call team) that stands in for
// Teamwork Graph reads on a site that has no Jira project or team yet. Tokens in
// steps line up with those work items, so four of the six pages read STALE and
// two TRUSTED. The escalation contact is the account that sets the demo up; it is
// not a member of the demo team, so R2 fires.
import { buildPlan } from '../../seed/jira-plan.mjs';

export const DEMO_LABEL = 'runbook';
export const DEMO_PROJECT_KEY = 'PAY';
export const DEMO_SPACE = { key: 'SRE', name: 'SRE Runbooks (demo)' };
export const DEMO_BANNER = 'DEMO DATA (Still True): fictional runbook for the demo workspace.';

const DAY = 86_400_000;
const t = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const code = (text) => t(text, [{ type: 'code' }]);
const p = (...inline) => ({ type: 'paragraph', content: inline });
const h = (level, text) => ({ type: 'heading', attrs: { level }, content: [t(text)] });
const ol = (items) => ({ type: 'orderedList', attrs: { order: 1 }, content: items.map((inline) => ({ type: 'listItem', content: [p(...inline)] })) });
const cell = (...inline) => ({ type: 'tableCell', attrs: {}, content: [p(...inline)] });
const row = (a, b) => ({ type: 'tableRow', content: [cell(t(a)), cell(...b)] });
const dateNode = (ms) => ({ type: 'date', attrs: { timestamp: String(ms) } });

function runbook({ intro, steps, reviewedDaysAgo, contact, now }) {
  const content = [
    p(t(DEMO_BANNER, [{ type: 'em' }])),
    p(t(intro)),
    h(2, 'Page properties'),
    { type: 'table', attrs: { isNumberColumnEnabled: false, layout: 'default' }, content: [
      row('Service owner', [t('SRE On-call')]),
      row('Last reviewed', [dateNode(now - reviewedDaysAgo * DAY)]),
    ] },
    h(2, 'Procedure'),
    ol(steps),
  ];
  if (contact) {
    content.push(h(2, 'Escalation contacts'));
    content.push(p(t(`${contact.role}: `), { type: 'mention', attrs: { id: contact.accountId, text: `@${contact.name}` } }));
  }
  return { type: 'doc', version: 1, content };
}

export function buildDemoRunbooks({ contactAccountId, contactName, now = Date.now() }) {
  const contact = (role) => (contactAccountId ? { accountId: contactAccountId, name: contactName || 'On-call contact', role } : null);
  return [
    { title: 'Payments DB failover', doc: runbook({
      now, reviewedDaysAgo: 210, contact: contact('Database on-call'),
      intro: 'Use when the payments primary stops accepting writes.',
      steps: [
        [t('Page the database on-call and open an incident channel.')],
        [t('Freeze deploys to the payments service.')],
        [t('Pause connections on '), code('pgbouncer-01'), t(' then promote '), code('pg-payments-replica-02'), t('.')],
        [t('Point the writer endpoint at the new primary and resume traffic.')],
        [t('Watch the dashboard '), code('Payments Worker Health'), t(' until queue depth stays under 100.')],
        [t('Unfreeze deploys and write the timeline.')],
      ] }) },
    { title: 'Kafka consumer lag', doc: runbook({
      now, reviewedDaysAgo: 150, contact: null,
      intro: 'Use when the payments consumer group falls behind by more than five minutes.',
      steps: [
        [t('Check lag per partition on the consumer dashboard.')],
        [t('If the stuck partition lives on '), code('kafka-old-01'), t(', reset the offset for that partition only.')],
        [t('Scale the consumer deployment by two replicas.')],
        [t('Confirm lag is falling for ten minutes before closing the incident.')],
      ] }) },
    { title: 'TLS certificate rotation', doc: runbook({
      now, reviewedDaysAgo: 120, contact: null,
      intro: 'Use for the quarterly rotation of edge certificates.',
      steps: [
        [t('Request a new certificate from the issuer '), code('letsencrypt-staging'), t('.')],
        [t('Upload the bundle to the edge load balancer.')],
        [t('Verify the chain with openssl s_client against the public hostname.')],
        [t('Record the new expiry date in the service catalog.')],
      ] }) },
    { title: 'Auth0 degradation', doc: runbook({
      now, reviewedDaysAgo: 30, contact: null,
      intro: 'Use when login latency or failures spike and the identity provider status page is amber.',
      steps: [
        [t('Check the provider status page and our login error rate.')],
        [t('Switch the login page to the cached session banner.')],
        [t('Raise the session TTL to four hours for the duration of the incident.')],
        [t('Post a status page update every thirty minutes.')],
      ] }) },
    { title: 'CDN purge', doc: runbook({
      now, reviewedDaysAgo: 20, contact: null,
      intro: 'Use when stale assets are served after a release.',
      steps: [
        [t('Purge by surrogate key, never by full path wildcard.')],
        [t('Confirm the purge job reports success in the CDN console.')],
        [t('Fetch the asset with a cache-bypass header and compare checksums.')],
      ] }) },
    { title: 'DR restore', doc: runbook({
      now, reviewedDaysAgo: 330, contact: contact('Recovery lead'),
      intro: 'Use for a full restore of the payments database from the last snapshot.',
      steps: [
        [t('Declare a disaster recovery event and notify the recovery lead.')],
        [t('Restore the most recent snapshot into the recovery account.')],
        [t('Replay the write-ahead log up to the declared recovery point.')],
        [t('Run the reconciliation job and sign off with finance.')],
      ] }) },
  ];
}

const HOUR = 3_600_000;
const DEMO_TEAM_MEMBERS = [
  { accountId: 'still-true-demo-dana', name: 'Dana Whitfield' },
  { accountId: 'still-true-demo-marcus', name: 'Marcus Oyelaran' },
  { accountId: 'still-true-demo-ines', name: 'Ines Carvalho' },
];

/**
 * The dataset the rule engine reads in place of Teamwork Graph when a space is in demo mode.
 * Rows carry the exact shape createGraph() returns, so the engine cannot tell them from live reads.
 */
export function buildDemoData({ now = Date.now(), spaceKey = DEMO_SPACE.key, previousConfig = null } = {}) {
  const project = { ari: 'demo:project/PAY', key: DEMO_PROJECT_KEY, name: 'Payments (demo data)' };
  const workItems = buildPlan().map((p, i) => ({
    key: `PAY-${i + 1}`, summary: p.summary, statusName: p.done ? 'Done' : 'To Do', statusCategory: p.done ? 'done' : 'new',
    resolvedAt: p.done ? new Date(now - (i + 1) * HOUR).toISOString() : null, webUrl: null,
  }));
  return {
    spaceKey, createdAt: new Date(now).toISOString(), previousConfig, project, workItems,
    team: { ari: 'demo:team/sre-on-call', name: 'SRE On-call (demo data)', members: DEMO_TEAM_MEMBERS },
  };
}

export const demoFacts = (d) => ({
  workItems: { status: 'ok', rows: d.workItems, truncated: false },
  members: { status: 'ok', teamName: d.team.name, rows: d.team.members },
  owners: { status: 'ok', rows: [d.team.members[0]] },
});
