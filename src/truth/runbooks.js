// Still True orchestration: read the page, read the graph, run the engine,
// and carry out the human-approved actions (apply fix, mark verified, flag,
// dismiss, settings, demo). Everything the viewer sees comes from asUser reads;
// every state change writes a receipt.
import { hashObject } from '../core/hash.js';
import { ConfluenceError } from '../core/confluence.js';
import { DEMO_PROJECT_KEY, buildDemoData, buildDemoRunbooks, demoFacts, DEMO_LABEL, DEMO_SPACE } from '../core/seed.js';
import { hasToken, parsePage, replaceInStep } from './adf.js';
import { evaluate, verdictLabel } from './engine.js';
import { createGraph, isAri, projectAri, spaceAri } from './graph.js';

const RANK = { STALE: 0, UNKNOWN: 1, REVIEW: 2, TRUSTED: 3 };
export const MAX_RUNBOOKS = 20;
const MAX_NOTE = 300;
const MAX_AFTER = 300;
const fail = (...errors) => ({ ok: false, errors });
const bad = (s) => /[\u0000-\u001f\u007f]/.test(s);

export function createRunbooks({ confluence, twg, store, now = () => new Date() }) {
  const spaces = new Map();
  const spaceOf = async (id) => { if (!spaces.has(id)) spaces.set(id, await confluence.getSpace(id)); return spaces.get(id); };

  /** One live check of one page. ctx: { cloudId, accountId, graphCache }. */
  async function check(pageId, ctx) {
    const page = await confluence.getPage(pageId);
    const space = await spaceOf(page.spaceId);
    const config = await store.getConfig(space.key);
    const parsed = parsePage(page.doc);
    const reviewed = await store.reviewedFor(pageId, { property: parsed.lastReviewed, createdAt: page.createdAt });
    // A space in demo mode reads the labelled demo dataset in place of Teamwork Graph; the engine below is the same.
    const demo = config.demo ? await store.demoData() : null;
    if (config.demo && !demo) throw new Error('The demo dataset is missing. Press Set up demo on Runbook Health to restore it.');
    const graph = createGraph({ request: twg, cache: ctx.graphCache });
    const facts = demo ? demoFacts(demo) : Object.fromEntries(await Promise.all([
      graph.workItems(config.jiraProjects.map((x) => x.ari)).then((r) => ['workItems', r]),
      graph.members(config.owningTeamAri, config.owningTeamName).then((r) => ['members', r]),
      graph.owners(ctx.cloudId, pageId).then((r) => ['owners', r]),
    ]));
    const source = demo ? 'demo' : 'graph';
    // Done items the Jira trigger saw join the rows of a mapped project the graph has not returned (yet).
    const mapped = new Set(config.jiraProjects.map((x) => x.key).filter(Boolean));
    const seen = new Set((facts.workItems.rows || []).map((w) => w.key));
    const events = facts.workItems.status === 'ok' ? (await store.jiraEvents()).filter((e) => mapped.has(e.key.split('-')[0]) && !seen.has(e.key)) : [];
    const { workItems, members, owners } = { ...facts, workItems: { ...facts.workItems, rows: [...(facts.workItems.rows || []).map((w) => ({ ...w, source })), ...events] }, members: { ...facts.members, source } };
    const result = evaluate({
      page, parsed, facts: { workItems, members, owners }, config,
      flags: await store.flagsFor(pageId), dismissed: await store.dismissedFor(pageId, page.version),
      reviewed, now: now(),
    });
    const record = {
      pageId, spaceKey: space.key, title: page.title, pageVersion: page.version,
      verdict: result.verdict, label: verdictLabel(result), staleCount: result.staleCount,
      reviewedAt: result.reviewedAt, reviewedSource: result.reviewedSource,
      findings: result.findings, dismissed: result.dismissed,
      demo: !!demo, dataSource: source,
      owners: owners.rows.map((o) => o.name || o.accountId),
      projects: config.jiraProjects.map((x) => (x.key || `project ${x.ari.split('/').pop()}`) + (demo ? ' (demo data)' : '')),
      steps: parsed.steps.map((s) => ({ index: s.index, label: s.label, text: s.text })),
      computedAt: now().toISOString(), computedBy: ctx.accountId || null,
    };
    await store.cacheRunbook(record);
    return { record, page };
  }

  const newCtx = (ctx) => ({ ...ctx, graphCache: ctx.graphCache || new Map() });
  const view = async (pageId, ctx) => {
    const { record } = await check(pageId, newCtx(ctx));
    return {
      ...record,
      proposals: (await store.proposalsFor(pageId)).filter((p) => p.status === 'open'),
      flags: (await store.flagsFor(pageId)).filter((f) => !f.resolved),
      receipts: (await store.listReceipts({ pageId })).slice(-10).reverse(),
    };
  };

  async function list({ spaceKey } = {}, ctx) {
    const searched = await confluence.searchRunbooks({ spaceKey, limit: MAX_RUNBOOKS + 1 });
    // The search index trails page creation by seconds. Pages Set up demo created and labelled are runbooks by construction.
    const unindexed = (await store.demoPages()).filter((t) => (!spaceKey || t.spaceKey === spaceKey) && !searched.some((s) => s.id === t.id)).map((t) => ({ ...t, tracked: true }));
    const found = [...searched, ...unindexed];
    const pages = found.slice(0, MAX_RUNBOOKS);
    const graphCache = new Map();
    const records = [];
    for (let i = 0; i < pages.length; i += 3) {
      records.push(...await Promise.all(pages.slice(i, i + 3).map(async (pg) => {
        try { return (await check(pg.id, { ...ctx, graphCache })).record; } catch (e) {
          if (pg.tracked && e.status === 404) return null;
          return { pageId: pg.id, spaceKey: pg.spaceKey, title: pg.title, verdict: 'UNKNOWN', label: 'UNKNOWN', staleCount: 0, findings: [{ rule: 'UNKNOWN', severity: 'UNKNOWN', evidence: { read: 'page', detail: e.message, fix: 'Open the page to confirm you can view it.' } }] };
        }
      })));
    }
    const shown = records.filter(Boolean);
    shown.sort((a, b) => RANK[a.verdict] - RANK[b.verdict] || b.staleCount - a.staleCount || a.title.localeCompare(b.title));
    return { runbooks: shown, truncated: found.length > MAX_RUNBOOKS };
  }

  /** Rovo / MCP by title or id: finds the page, then checks it. */
  async function resolvePage({ pageId, title, spaceKey }) {
    if (pageId) return { id: String(pageId) };
    if (!title) return { error: 'Give a pageId or the runbook title.' };
    const hits = await confluence.findByTitle(title, spaceKey);
    if (!hits.length) return { error: `No page titled "${title}" that you can see.` };
    if (hits.length > 1) return { error: `${hits.length} pages match "${title}": ${hits.map((h) => `${h.title} (${h.spaceKey}, id ${h.id})`).join('; ')}. Pass pageId.` };
    return { id: hits[0].id };
  }

  async function applyProposal(proposal, ctx) {
    if (!(await store.claimDecision(proposal.id, ctx.accountId))) return fail('This proposal was already decided.');
    try {
      const page = await confluence.getPage(proposal.pageId);
      const { doc, count } = replaceInStep(page.doc, proposal.stepIndex, proposal.before, proposal.after);
      if (!count) {
        await store.releaseDecision(proposal.id);
        return fail(`Step ${proposal.stepIndex} no longer contains "${proposal.before}". The page changed since this was proposed; re-check it.`);
      }
      await confluence.putPage(page, doc, `Still True: ${proposal.before} -> ${proposal.after} (step ${proposal.stepIndex})`);
      const settled = await store.settleProposal(proposal, 'applied', ctx.accountId);
      const receipt = await store.appendReceipt({
        type: 'fix-applied', pageId: proposal.pageId, pageVersion: page.version + 1, actor: ctx.accountId, proposalId: proposal.id,
        payloadDigest: hashObject({ stepIndex: proposal.stepIndex, before: proposal.before, after: proposal.after, from: page.version, to: page.version + 1 }),
      });
      return { ok: true, proposal: settled, receipt, replaced: count };
    } catch (e) {
      await store.releaseDecision(proposal.id);
      return fail(e instanceof ConfluenceError && e.status === 409
        ? 'The page was edited while you were applying this. Re-check it and apply again.'
        : e instanceof ConfluenceError && e.status === 403 ? 'You do not have permission to edit this page.' : e.message);
    }
  }

  async function discoverLive(space, previous, ctx) {
    const graph = createGraph({ request: twg, cache: new Map() });
    const linked = await graph.teamsForSpace(spaceAri(ctx.cloudId, space.id));
    const teams = linked.rows.slice(0, 5);
    if (previous?.owningTeamAri && !teams.some((t) => t.ari === previous.owningTeamAri)) teams.push({ ari: previous.owningTeamAri, name: previous.owningTeamName });
    if (!teams.length) return { found: null, reason: `No team is linked to space ${space.key} in Atlassian Teams (teams read ${linked.status}).` };
    for (const team of teams) {
      const project = (await graph.jiraProjectsForTeam(team.ari)).rows.find((p) => p.key === DEMO_PROJECT_KEY);
      if (!project) continue;
      const [work, members] = await Promise.all([graph.workItems([project.ari]), graph.members(team.ari, team.name)]);
      if (work.status === 'ok' && work.rows.length && members.status === 'ok' && members.rows.length) return { found: { team, project } };
    }
    return { found: null, reason: `No team linked to space ${space.key} owns a readable ${DEMO_PROJECT_KEY} project.` };
  }

  return {
    check: (pageId, ctx) => check(pageId, newCtx(ctx)).then((r) => r.record),
    view, list, resolvePage,

    /** The "Apply suggestion" button: a rule-sourced proposal that this human decides in the same click. */
    async applyFinding({ pageId, findingId }, ctx) {
      const { record } = await check(pageId, newCtx(ctx));
      const finding = record.findings.find((f) => f.id === findingId && f.suggestion);
      if (!finding) return fail('That finding is gone or has no suggested change. Re-check the page.');
      const { proposal } = await store.createProposal({
        pageId, stepIndex: finding.step.index, before: finding.suggestion.before, after: finding.suggestion.after,
        rationale: `${finding.evidence.key}: ${finding.evidence.summary}`, source: 'rule', createdBy: ctx.accountId,
      });
      return applyProposal(proposal, ctx);
    },

    /** Rovo propose-fix: stores an open proposal. Never edits the page. */
    async propose({ pageId, stepIndex, before, after, rationale }, ctx) {
      const index = Number(stepIndex);
      if (!pageId || !Number.isInteger(index) || index < 1) return fail('pageId and a step number are required.');
      if (typeof before !== 'string' || typeof after !== 'string' || !before.trim() || !after.trim()) return fail('before and after text are required.');
      if (after.length > MAX_AFTER || bad(after) || bad(before)) return fail('after must be plain text under 300 characters.');
      if (before === after) return fail('before and after are identical.');
      const parsed = parsePage((await confluence.getPage(pageId)).doc);
      const step = parsed.steps.find((s) => s.index === index);
      if (!step) return fail(`The page has no step ${index}.`);
      if (!hasToken(step.text, before)) return fail(`Step ${index} does not contain "${before}" as a whole token, so nothing can be replaced there.`);
      const { proposal, created } = await store.createProposal({ pageId, stepIndex: index, before, after, rationale: String(rationale || '').slice(0, 500), source: 'rovo', createdBy: ctx.accountId });
      return { ok: true, proposal, created };
    },

    async decide({ proposalId, decision }, ctx) {
      const proposal = await store.getProposal(proposalId);
      if (!proposal) return fail('Proposal not found.');
      if (proposal.status !== 'open') return fail(`This proposal is already ${proposal.status}.`);
      if (decision === 'reject') {
        if (!(await store.claimDecision(proposal.id, ctx.accountId))) return fail('This proposal was already decided.');
        const settled = await store.settleProposal(proposal, 'rejected', ctx.accountId);
        const receipt = await store.appendReceipt({ type: 'dismiss', pageId: proposal.pageId, actor: ctx.accountId, proposalId: proposal.id, detail: 'proposal rejected', payloadDigest: hashObject({ proposalId: proposal.id, decision }) });
        return { ok: true, proposal: settled, receipt };
      }
      if (decision !== 'apply') return fail('decision must be apply or reject.');
      return applyProposal(proposal, ctx);
    },

    async markVerified({ pageId, confirmed }, ctx) {
      if (confirmed !== true) return fail('Tick "I reviewed every step" before marking this runbook verified.');
      if (!(await confluence.canUpdatePage(pageId).catch(() => false))) return fail('Only someone who can edit this page can mark it verified.');
      const { record } = await check(pageId, newCtx(ctx));
      const receipt = await store.appendReceipt({
        type: 'verified', pageId, pageVersion: record.pageVersion, actor: ctx.accountId,
        payloadDigest: hashObject({ findings: record.findings.map((f) => f.id).sort(), dismissed: record.dismissed.map((f) => f.id).sort() }),
        detail: `${record.verdict} at review: ${record.findings.length} open finding(s), ${record.dismissed.length} dismissed`,
      });
      await store.resolveFlags(pageId);
      return { ok: true, receipt, runbook: await view(pageId, ctx) };
    },

    async flagStep({ pageId, stepIndex, note }, ctx) {
      const text = String(note || '').trim();
      if (text.length < 3 || text.length > MAX_NOTE || bad(text)) return fail('Say what is wrong in 3 to 300 characters.');
      const index = Number(stepIndex);
      const parsed = parsePage((await confluence.getPage(pageId)).doc);
      if (!parsed.steps.some((s) => s.index === index)) return fail(`The page has no step ${stepIndex}.`);
      const flag = await store.addFlag({ pageId, stepIndex: index, note: text, accountId: ctx.accountId });
      const receipt = await store.appendReceipt({ type: 'flag', pageId, actor: ctx.accountId, detail: `step ${index}`, payloadDigest: hashObject({ stepIndex: index, note: text }) });
      return { ok: true, flag, receipt, runbook: await view(pageId, ctx) };
    },

    async dismiss({ pageId, findingId, reason }, ctx) {
      const why = String(reason || '').trim();
      if (why.length < 3 || why.length > MAX_NOTE || bad(why)) return fail('Give a reason of 3 to 300 characters.');
      const { record } = await check(pageId, newCtx(ctx));
      const finding = record.findings.find((f) => f.id === findingId && f.severity !== 'UNKNOWN');
      if (!finding) return fail('That finding is gone or cannot be dismissed. UNKNOWN is never dismissable.');
      await store.dismiss({ pageId, pageVersion: record.pageVersion, findingId, rule: finding.rule, reason: why, accountId: ctx.accountId });
      const receipt = await store.appendReceipt({ type: 'dismiss', pageId, pageVersion: record.pageVersion, actor: ctx.accountId, detail: finding.rule, payloadDigest: hashObject({ findingId, rule: finding.rule, reason: why }) });
      return { ok: true, receipt, runbook: await view(pageId, ctx) };
    },

    // --- settings ---------------------------------------------------------
    async settings({ spaceKey }, ctx) {
      const space = await confluence.spaceByKey(spaceKey);
      const graph = createGraph({ request: twg, cache: new Map() });
      const teams = await graph.teamsForSpace(spaceAri(ctx.cloudId, space.id));
      const withProjects = [];
      for (const team of teams.rows.slice(0, 5)) {
        const projects = await graph.jiraProjectsForTeam(team.ari);
        withProjects.push({ ...team, projects: projects.rows, projectsStatus: projects.status });
      }
      return {
        space, config: await store.getConfig(space.key), canAdmin: await confluence.canAdminSpace(space.key),
        teams: withProjects, teamsStatus: teams.status, teamsError: teams.error || null,
      };
    },

    async saveSettings({ spaceKey, owningTeamAri, owningTeamName, projects, reviewAgeDays, churnThreshold }, ctx) {
      if (!(await confluence.canAdminSpace(spaceKey))) return fail(`Only a space admin of ${spaceKey} can change these settings.`);
      if (owningTeamAri && !isAri(owningTeamAri)) return fail('The owning team must be an ARI such as ari:cloud:identity::team/<id>. Pick one from the detected teams.');
      const age = Number(reviewAgeDays ?? 180), churn = Number(churnThreshold ?? 15);
      if (!Number.isInteger(age) || age < 1 || age > 3650) return fail('Review age must be a whole number of days between 1 and 3650.');
      if (!Number.isInteger(churn) || churn < 1 || churn > 500) return fail('Churn threshold must be a whole number between 1 and 500.');
      const entries = String(projects || '').split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
      const graph = createGraph({ request: twg, cache: new Map() });
      const known = owningTeamAri ? (await graph.jiraProjectsForTeam(owningTeamAri)).rows : [];
      const resolved = [], errors = [];
      for (const entry of entries) {
        if (isAri(entry)) { resolved.push({ ari: entry, key: known.find((k) => k.ari === entry)?.key || null }); continue; }
        const hit = known.find((k) => k.key?.toUpperCase() === entry.toUpperCase());
        if (hit) resolved.push({ ari: hit.ari, key: hit.key });
        else if (/^\d+$/.test(entry)) resolved.push({ ari: projectAri(ctx.cloudId, entry), key: null });
        else errors.push(`${entry}: not linked to the owning team in Atlassian Teams. Link the project to the team there, or paste the project ARI or numeric project id.`);
      }
      if (errors.length) return fail(...errors);
      const config = await store.saveConfig(spaceKey, { jiraProjects: resolved, owningTeamAri, owningTeamName, reviewAgeDays: age, churnThreshold: churn });
      return { ok: true, config };
    },

    // --- demo -------------------------------------------------------------
    // Live first: when a team linked to this space owns the PAY project and both reads answer with rows, the
    // runbooks read live Jira and Teams data. The stored dataset seeds only sites that cannot answer.
    // One click: the SRE space (created when absent), six labelled runbook pages, and the
    // demo dataset (PAY work, SRE On-call team) that the space then reads in place of Teamwork Graph.
    async setupDemo(_, ctx) {
      let space, createdSpace = false;
      try {
        space = await confluence.spaceByKey(DEMO_SPACE.key);
        if (!(await confluence.canAdminSpace(space.key))) return fail(`Only a space admin of ${space.key} can set up the demo.`);
      } catch (e) {
        if (!(e instanceof ConfluenceError && e.status === 404)) throw e;
        space = await confluence.createSpace(DEMO_SPACE);
        createdSpace = true;
      }
      const tracked = await store.demoPages();
      const created = [], reused = [];
      const nowMs = now().getTime();
      await Promise.all(buildDemoRunbooks({ contactAccountId: ctx.accountId, contactName: 'Priya Nair', now: nowMs }).map(async (rb) => {
        const existing = tracked.find((t) => t.title === rb.title && t.spaceKey === space.key) || (await confluence.findByTitle(rb.title, space.key))[0];
        if (existing) { reused.push(existing.title); return; }
        const page = await confluence.createPage({ spaceId: space.id, title: rb.title, doc: rb.doc });
        await confluence.addLabel(page.id, DEMO_LABEL);
        tracked.push({ id: page.id, title: page.title, spaceKey: space.key });
        created.push(page.title);
      }));
      await store.setDemoPages(tracked);
      const current = await store.rawConfig(space.key);
      const live = await discoverLive(space, current?.demo ? (await store.demoData())?.previousConfig : current, ctx);
      if (live.found) {
        if (!current || current.demo) {
          await store.saveConfig(space.key, { jiraProjects: [{ ari: live.found.project.ari, key: live.found.project.key }], owningTeamAri: live.found.team.ari, owningTeamName: live.found.team.name });
        }
        await store.clearDemoData();
        return { ok: true, source: 'live', space: space.key, createdSpace, created, reused, project: live.found.project.key, team: live.found.team.name };
      }
      const previous = (await store.demoData())?.previousConfig ?? (current?.demo ? null : current);
      const data = buildDemoData({ now: nowMs, spaceKey: space.key, previousConfig: previous });
      await store.setDemoData(data);
      await store.saveConfig(space.key, { jiraProjects: [{ ari: data.project.ari, key: data.project.key }], owningTeamAri: data.team.ari, owningTeamName: data.team.name, demo: true });
      return { ok: true, source: 'demo', reason: live.reason, space: space.key, createdSpace, created, reused, project: data.project.key, team: data.team.name };
    },

    async purgeDemo(_, ctx) {
      const tracked = await store.demoPages();
      const spaceKeys = [...new Set(tracked.map((t) => t.spaceKey))];
      for (const key of spaceKeys) if (!(await confluence.canAdminSpace(key))) return fail(`Only a space admin of ${key} can purge demo runbooks.`);
      const removed = [], kept = [];
      for (const pg of tracked) {
        try { await confluence.deletePage(pg.id); removed.push(pg.title); } catch (e) {
          if (e instanceof ConfluenceError && e.status === 404) removed.push(pg.title); else kept.push(`${pg.title}: ${e.message}`);
        }
        await store.dropCached(pg.id); await store.resolveFlags(pg.id); await store.clearDismissals(pg.id);
      }
      await store.setDemoPages(tracked.filter((t) => kept.some((k) => k.startsWith(t.title))));
      if (kept.length) return { ok: false, removed, errors: kept };
      // The space goes back to the settings it had before the demo; settings an admin saved over the demo stay.
      const data = await store.demoData();
      if (data) {
        if ((await store.rawConfig(data.spaceKey))?.demo) {
          if (data.previousConfig) await store.saveConfig(data.spaceKey, data.previousConfig); else await store.dropConfig(data.spaceKey);
        }
        await store.clearDemoData();
      }
      return { ok: true, removed };
    },
  };
}
