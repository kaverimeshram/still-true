// The 30 PAY work items behind the Still True demo. Pure data: seed/jira-seed.mjs
// sends them to Jira, test/seed.test.js proves they contradict the demo runbooks.
// The first four are created first, so on a fresh PAY project they are PAY-1 to PAY-4.
export const DEMO_LABEL = 'still-true-demo';

const CONTRADICTING = [
  'Remove pgbouncer-01 from payments path',
  'Rename Payments Worker Health dashboard to svc-payments-consumer',
  'Decommission kafka-old-01',
  'Migrate cert issuer from letsencrypt-staging to acm-prod',
];
const DONE = [
  'Tune payment retry backoff', 'Add idempotency key to refund endpoint', 'Raise worker pool size for settlement',
  'Fix rounding in multi-currency totals', 'Document refund SLA in the service catalog', 'Add alert for stuck settlement batches',
  'Cache merchant config lookups', 'Trim logging noise in the payout service', 'Update retry limits for the ledger writer', 'Backfill missing settlement ids',
];
const OPEN = [
  'Evaluate network tokens for card on file', 'Plan Q1 failover game day', 'Add dashboards for payout latency', 'Review PCI scope for the new gateway',
  'Spike: async refunds', 'Reduce cold start time of the webhook handler', 'Add contract tests for the issuer API', 'Migrate settlement reports to the warehouse',
  'Improve error messages on declined cards', 'Design merchant-facing dispute timeline', 'Add rate limits to the payout API', 'Audit service account permissions',
  'Write runbook for the reconciliation job', 'Prototype instant payouts', 'Clean up unused feature flags', 'Review on-call handoff template',
];

/** [{ summary, done }] in creation order. */
export const buildPlan = () => [
  ...CONTRADICTING.map((summary) => ({ summary, done: true, contradicts: true })),
  ...DONE.map((summary) => ({ summary, done: true })),
  ...OPEN.map((summary) => ({ summary, done: false })),
];
