// Still True Forge backend. Handlers referenced by manifest.yml (index.<fn>).
// All logic lives in src/truth (pure engine, graph reads, orchestration) and
// src/core (store, Confluence wrappers); this file only adapts Forge surfaces:
// UI Kit resolvers, Rovo action and MCP tool handlers, and the byline's
// dynamic properties.
//
// Invariants:
// - Verdicts are deterministic (src/truth/engine.js). No LLM decides.
// - Page text, labels, owners, team members and Jira work are read as the
//   viewing user (asUser), so nobody sees a runbook or ticket they cannot open.
// - The only write to a Confluence page is applyProposal, reached only by a
//   human click (Apply suggestion in the popup). Rovo propose-fix stores an
//   open proposal and never touches the page.
// - No external egress: Confluence REST, Teamwork Graph and Forge KVS only.
import ResolverModule from '@forge/resolver';
import api from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import { confluence, confluenceAsApp } from './core/confluence.js';
import { jira } from './core/jira.js';
import { createStore } from './core/store.js';
import { createRunbooks } from './truth/runbooks.js';
import { createJiraTrigger } from './truth/jiraTrigger.js';

// KVS adapter. getMany() returns 10 by default and 100 at most, with
// nextCursor: page through it so nothing past the first page is dropped.
const kv = {
  get: (key) => kvs.get(key),
  set: (key, value) => kvs.set(key, value),
  delete: (key) => kvs.delete(key),
  // Atomic create-if-absent. A throw counts as "taken" only when the key is then readable.
  async claim(key, value) {
    try {
      await kvs.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' });
      return true;
    } catch (e) {
      if ((await kvs.get(key)) !== undefined) return false;
      throw e;
    }
  },
  async queryPrefix(prefix) {
    const out = [];
    let cursor;
    do {
      let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
      if (cursor) query = query.cursor(cursor);
      const { results, nextCursor } = await query.getMany();
      for (const r of results) out.push({ key: r.key, value: r.value });
      cursor = nextCursor;
    } while (cursor);
    return out;
  },
};

const store = createStore({ kv });
// The third argument must name the operation inside the query document.
const twg = (query, variables) => api.asUser().requestTeamworkGraph(query, variables, /query\s+(\w+)/.exec(query)?.[1]);
const runbooks = createRunbooks({ confluence, twg, store });
const onIssueUpdated = createJiraTrigger({ confluence: confluenceAsApp, jira, store });
/** avi:jira:updated:issue. Throws on a failed Jira or Confluence call so Forge logs it. */
export const onJiraIssueUpdated = (event) => onIssueUpdated(event).catch((e) => { console.error(`Jira trigger failed for ${event?.issue?.key}: ${e.message}`); throw e; });

// Forge bundles "type": "module" sources as strict ESM, where the default
// import of this CJS package is module.exports, not the class.
const Resolver = ResolverModule.default ?? ResolverModule;
const resolver = new Resolver();

const PAGE_ID = /^\d{1,20}$/;
const ctxOf = (context, payload) => ({
  cloudId: context?.cloudId || payload?.context?.cloudId || null,
  accountId: context?.accountId || context?.principal?.accountId || payload?.context?.accountId || null,
});
const pageIdOf = (context, payload) => {
  const id = String(payload?.pageId || context?.extension?.content?.id || '');
  if (!PAGE_ID.test(id)) throw new Error('This surface has no Confluence page. Open a runbook page, or pick one in Runbook Health.');
  return id;
};
// Errors surface in the UI as a message, never as a stack.
const guard = (fn) => async (req) => {
  try { return await fn(req); } catch (e) { return { ok: false, errors: [e.message || 'request failed'] }; }
};

resolver.define('getRunbook', guard(async ({ payload, context }) => ({ ok: true, runbook: await runbooks.view(pageIdOf(context, payload), ctxOf(context, payload)) })));
resolver.define('listRunbooks', guard(async ({ payload, context }) => ({ ok: true, ...(await runbooks.list({ spaceKey: payload?.spaceKey || undefined }, ctxOf(context, payload))) })));
resolver.define('applyFinding', guard(async ({ payload, context }) => runbooks.applyFinding({ pageId: pageIdOf(context, payload), findingId: String(payload?.findingId || '') }, ctxOf(context, payload))));
resolver.define('decideProposal', guard(async ({ payload, context }) => runbooks.decide({ proposalId: String(payload?.proposalId || ''), decision: payload?.decision }, ctxOf(context, payload))));
resolver.define('markVerified', guard(async ({ payload, context }) => runbooks.markVerified({ pageId: pageIdOf(context, payload), confirmed: payload?.confirmed }, ctxOf(context, payload))));
resolver.define('flagStep', guard(async ({ payload, context }) => runbooks.flagStep({ pageId: pageIdOf(context, payload), stepIndex: payload?.stepIndex, note: payload?.note }, ctxOf(context, payload))));
resolver.define('dismissFinding', guard(async ({ payload, context }) => runbooks.dismiss({ pageId: pageIdOf(context, payload), findingId: String(payload?.findingId || ''), reason: payload?.reason }, ctxOf(context, payload))));
resolver.define('getSettings', guard(async ({ payload, context }) => ({ ok: true, ...(await runbooks.settings({ spaceKey: String(payload?.spaceKey || '') }, ctxOf(context, payload))) })));
resolver.define('saveSettings', guard(async ({ payload, context }) => runbooks.saveSettings({ ...payload, spaceKey: String(payload?.spaceKey || '') }, ctxOf(context, payload))));
resolver.define('setupDemo', guard(async ({ payload, context }) => runbooks.setupDemo({}, ctxOf(context, payload))));
resolver.define('purgeDemo', guard(async ({ payload, context }) => runbooks.purgeDemo({}, ctxOf(context, payload))));
resolver.define('listReceipts', guard(async () => ({ ok: true, receipts: (await store.listReceipts()).slice(-50).reverse() })));
resolver.define('verifyReceipts', guard(async () => ({ ok: true, ...(await store.verifyChain()) })));
resolver.define('listConfigs', guard(async () => ({ ok: true, configs: await store.listConfigs() })));

export const handler = resolver.getDefinitions();
// manifest.yml resolverFn points at index.resolver.
export { handler as resolver };

// --- Byline: lozenge text from the cached verdict -----------------------------
// dynamicProperties runs without a page-view round trip, so it reads the verdict
// the last check cached (popup open, Runbook Health load, or a Rovo check).
const ago = (iso, now) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  return m < 5 ? null : m < 90 ? `${m}m ago` : m < 2880 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

export async function bylineProps(payload = {}) {
  const id = String(payload?.extension?.content?.id || '');
  const cached = PAGE_ID.test(id) ? await store.getCached(id) : null;
  if (!cached) return { title: 'Still True', tooltip: 'Open to check this page against shipped Jira work and the owning team.' };
  const age = ago(cached.computedAt, Date.now());
  return {
    title: age ? `${cached.label} · ${age}` : cached.label,
    tooltip: `Still True: ${cached.verdict}. Checked ${cached.computedAt}. Open to re-check against what shipped since.`,
  };
}

// --- Rovo action / MCP tool handlers (one handler per tool, two surfaces) -----
// payload carries the action inputs and, on a Confluence page, payload.context
// with the page identifiers. The caller's identity comes from context; inputs
// from the model are never used for authorisation. Every read runs asUser.
const quote = (f) => ({
  rule: f.rule, severity: f.severity, id: f.id,
  step: f.step ? `${f.step.label}: ${f.step.text}`.slice(0, 300) : null,
  evidence: f.evidence, suggestion: f.suggestion || null,
});
const summary = (r) => ({
  pageId: r.pageId, title: r.title, space: r.spaceKey, verdict: r.verdict, label: r.label,
  reviewedAt: r.reviewedAt, reviewedSource: r.reviewedSource, checkedAt: r.computedAt,
  dataSource: r.demo ? 'Labelled demo dataset stored in Still True (PAY work items and the SRE On-call team), not live Jira or Teams data.' : 'Live Jira work items and Atlassian Teams membership read through Teamwork Graph.',
  findings: r.findings.map(quote),
});

async function actionPage(payload, context) {
  const hit = await runbooks.resolvePage({
    pageId: payload?.pageId || payload?.context?.confluence?.contentId,
    title: payload?.title, spaceKey: payload?.spaceKey,
  });
  if (hit.error) throw new Error(hit.error);
  if (!PAGE_ID.test(hit.id)) throw new Error('pageId must be a numeric Confluence page id.');
  return hit.id;
}
const action = (fn) => async (payload = {}, context = {}) => {
  try { return await fn(payload, context, ctxOf(context, payload)); } catch (e) {
    return { verdict: 'UNKNOWN', error: e.message || 'check failed', note: 'Still True could not read the page or the graph, so it cannot call this runbook trusted.' };
  }
};

export const checkRunbook = action(async (payload, context, ctx) => {
  const record = await runbooks.check(await actionPage(payload, context), ctx);
  return {
    ...summary(record),
    note: 'Deterministic verdict computed just now from the page text, shipped Jira work and team membership. TRUSTED and REVIEW mean no STALE rule fired; UNKNOWN means a graph read was silent. Fixes go through propose-fix and a human applies them.',
  };
});

export const listStaleRunbooks = action(async (payload, context, ctx) => {
  const { runbooks: all, truncated } = await runbooks.list({ spaceKey: payload?.spaceKey || undefined }, ctx);
  const open = all.filter((r) => r.verdict !== 'TRUSTED');
  return {
    checked: all.length, truncated, trusted: all.length - open.length,
    runbooks: open.map((r) => ({ pageId: r.pageId, title: r.title, space: r.spaceKey, verdict: r.verdict, label: r.label, topFinding: r.findings[0] ? quote(r.findings[0]) : null })),
  };
});

export const proposeFix = action(async (payload, context, ctx) => {
  const pageId = await actionPage(payload, context);
  const result = await runbooks.propose({ pageId, stepIndex: payload?.stepIndex, before: payload?.before, after: payload?.after, rationale: payload?.rationale }, ctx);
  if (!result.ok) return { error: result.errors.join('; ') };
  return {
    proposalId: result.proposal.id, status: result.proposal.status, pageId,
    note: 'Open proposal stored. The page is unchanged. A person applies or rejects it from the Still True popup on the page.',
  };
});
