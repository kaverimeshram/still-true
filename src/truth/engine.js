// Still True rule engine. Pure and deterministic: no clock, no network, no LLM.
// Input is what the page says (parsePage) plus what the graph says (facts),
// output is a verdict with every finding quoted on both sides.
//
// Verdict order: STALE (a rule fired with evidence) > UNKNOWN (a read the
// config expects came back silent, so the page cannot be called clean) >
// REVIEW (a soft rule fired) > TRUSTED. UNKNOWN is never folded into TRUSTED.
import { hashObject } from '../core/hash.js';
import { hasToken } from './adf.js';

export const DEFAULTS = {
  reviewAgeDays: 180,
  churnThreshold: 15,
  changeVerbs: ['rename', 'remove', 'deprecate', 'decommission', 'migrate', 'replace', 'retire', 'sunset', 'delete'],
};

const DAY = 86_400_000;
const ms = (iso) => { const t = Date.parse(iso); return Number.isNaN(t) ? null : t; };
const stem = (v) => v.toLowerCase().replace(/e$/, '');
const verbRegex = (verbs) => new RegExp(`\\b(?:${verbs.map((v) => stem(v).replace(/[^a-z]/g, '')).filter(Boolean).join('|')})\\w*`, 'i');

const clean = (s) => s.trim().replace(/[.,;:]+$/, '');

const SPLITS = [
  /\brenam\w*\s+(.+?)\s+to\s+(.+)$/i,
  /\bfrom\s+(.+?)\s+to\s+(.+)$/i,
  /\breplac\w*\s+(.+?)\s+with\s+(.+)$/i,
  /\b(?:migrat|mov|switch|repoint)\w*\s+(.+?)\s+to\s+(.+)$/i,
  /^(.+?)\s*(?:->|=>|\u2192)\s*(.+)$/,
];

/** "Rename A to B", "Migrate from A to B", "Replace A with B": subject is A, target is B. Otherwise the whole summary is the subject. */
export function splitChange(summary) {
  for (const p of SPLITS) {
    const m = p.exec(summary);
    if (m) return { subject: m[1], target: m[2].trim().replace(/[.,;:]+$/, '') };
  }
  return { subject: summary, target: null };
}

const IDENT = /^[A-Za-z0-9]+(?:[-_.][A-Za-z0-9]+)+$/;
const bare = (s) => s.trim().replace(/^[`'"]+|[`'"]+$/g, '');

/**
 * What replaced `token`: the summary first, then description lines. A description line only
 * counts when it names the token on its left side and an identifier (a-b, a.b, a_b) first on its right.
 */
function replacementFor(token, summary, description) {
  const { target } = splitChange(summary);
  if (target) {
    // an identifier token is replaced by an identifier: "Replace a-1 with b-2 after the resize" means b-2
    const first = bare(target.split(/\s+/)[0]).replace(/[.,;:]+$/, '');
    return IDENT.test(token) && IDENT.test(first) ? first : bare(target);
  }
  for (const line of String(description || '').split(/\r?\n/)) {
    const c = splitChange(line.replace(/^\s*[-*>\u2022]+\s*/, ''));
    const t = c.target && bare(c.target.split(/\s+/)[0]).replace(/[.,;:]+$/, '');
    if (t && IDENT.test(t) && hasToken(c.subject, token)) return t;
  }
  return null;
}

export function suggestionFor(token, summary, key, stepText = '', description = '') {
  const target = replacementFor(token, summary, description);
  if (target && target.toLowerCase() !== token.toLowerCase()) return { before: token, after: target, basis: 'rename' };
  if (stepText.includes(`[STALE per ${key}`)) return null;
  return { before: token, after: `${token} [STALE per ${key}: update this step]`, basis: 'annotate' };
}

/** R1 for one step and one Done work item: the finding when the item's change names a token of the step, else null. */
export function contradiction(step, w) {
  const { subject } = splitChange(w.summary);
  const t = step.tokens.find((tok) => hasToken(subject, tok.token));
  if (!t) return null;
  return {
    rule: 'STEP_CONTRADICTED', severity: 'STALE',
    step: { index: step.index, label: step.label, text: step.text },
    token: t.token,
    evidence: { kind: 'workItem', key: w.key, summary: w.summary, doneAt: w.resolvedAt, url: w.webUrl || null, source: w.source || null },
    suggestion: suggestionFor(t.token, w.summary, w.key, step.text, w.description),
  };
}

export const isChange = (summary, verbs = DEFAULTS.changeVerbs) => verbRegex(verbs).test(summary || '');

export const findingId = (f) => hashObject({
  rule: f.rule, step: f.step?.index ?? null,
  key: f.evidence.key || f.evidence.accountId || f.evidence.id || f.evidence.read || null,
}).slice(0, 12);

function finalize(findings) {
  return findings.map((f) => ({ ...f, id: findingId(f) }));
}

/**
 * page: { title, version, createdAt }, parsed: parsePage() output,
 * facts: { workItems, members, owners } each { status: 'ok' | 'denied' | 'failed' | 'unmapped', rows, ... },
 * config: space config, flags: [{ id, stepIndex, note, accountId, at, resolved }],
 * dismissed: Set of finding ids, reviewed: { at, source }, now: Date.
 */
export function evaluate({ page, parsed, facts, config = {}, flags = [], dismissed = new Set(), reviewed, now }) {
  const cfg = { ...DEFAULTS, ...config };
  const reviewedMs = ms(reviewed.at);
  const findings = [];
  const unknown = (read, detail, fix) => findings.push({
    rule: 'UNKNOWN', severity: 'UNKNOWN', evidence: { read, detail, fix },
  });

  // --- what the graph said about work, team and owners -----------------------
  const { workItems, members, owners } = facts;
  const readFailed = (name, f) => {
    if (f.status === 'unmapped') return unknown(name, f.detail, f.fix), true;
    if (f.status !== 'ok') return unknown(name, `${name} read ${f.status}: ${f.error || 'no detail'}`, 'Ask a site admin to grant the Teamwork Graph scopes to Still True, then re-check.'), true;
    if (!f.rows.length) return unknown(name, `${name} read returned no rows. A missing scope or admin grant also answers 200 with nothing.`, 'Check Apps > Manage apps > Still True > scopes, or the mapping in Settings.'), true;
    return false;
  };
  const workOk = !readFailed('jiraSpaceWorkItems', workItems);
  const membersOk = !readFailed('atlassianTeamMembers', members);
  const ownersOk = !readFailed('confluencePageOwners', owners);

  const memberIds = new Set(members.rows.map((m) => m.accountId));

  if (workOk) {
    const done = workItems.rows.filter((w) => w.statusCategory === 'done');
    const undated = done.filter((w) => ms(w.resolvedAt) === null);
    if (undated.length) unknown('jiraSpaceWorkItems', `${undated.length} Done work item(s) carry no resolution date: ${undated.slice(0, 5).map((w) => w.key).join(', ')}`, 'Check the read:graph:issue:jira scope.');
    const since = done.filter((w) => ms(w.resolvedAt) !== null && ms(w.resolvedAt) > reviewedMs);
    if (workItems.truncated && since.length) unknown('jiraSpaceWorkItems', `Work item read stopped at ${workItems.rows.length} items and the last page still held changes after the review date.`, 'Narrow the mapped Jira projects in Settings.');

    // R1 STEP_CONTRADICTED
    const verbs = verbRegex(cfg.changeVerbs);
    const changers = since.filter((w) => verbs.test(w.summary || ''));
    for (const step of parsed.steps) {
      const seen = new Set();
      for (const w of changers) {
        const f = contradiction(step, w);
        if (!f || seen.has(w.key)) continue;
        seen.add(w.key);
        findings.push(f);
      }
    }
    // R5 CHURN
    if (since.length >= cfg.churnThreshold) {
      const top = [...since].sort((a, b) => ms(b.resolvedAt) - ms(a.resolvedAt)).slice(0, 5).map((w) => w.key);
      findings.push({ rule: 'CHURN', severity: 'REVIEW', evidence: { kind: 'count', count: since.length, threshold: cfg.churnThreshold, top, since: reviewed.at } });
    }
  }

  // R2 ESCALATION_GONE
  if (membersOk && parsed.escalation.found) {
    for (const person of parsed.escalation.mentions) {
      if (memberIds.has(person.accountId)) continue;
      findings.push({
        rule: 'ESCALATION_GONE', severity: 'STALE',
        step: { index: null, label: 'Escalation', text: person.name ? `@${person.name}` : person.accountId },
        evidence: { kind: 'user', accountId: person.accountId, name: person.name, team: members.teamName || config.owningTeamName || 'the owning team', source: members.source || null },
      });
    }
  }

  // R3 RESPONDER_FLAG
  for (const f of flags) {
    if (f.resolved || !(ms(f.at) > reviewedMs)) continue;
    const step = parsed.steps.find((s) => s.index === f.stepIndex);
    findings.push({
      rule: 'RESPONDER_FLAG', severity: 'STALE',
      step: { index: f.stepIndex, label: step?.label || `Step ${f.stepIndex}`, text: step?.text || '' },
      evidence: { kind: 'flag', id: f.id, note: f.note, accountId: f.accountId, at: f.at },
    });
  }

  // R4 OWNER_GONE
  if (ownersOk && membersOk && !owners.rows.some((o) => memberIds.has(o.accountId))) {
    findings.push({
      rule: 'OWNER_GONE', severity: 'REVIEW',
      evidence: { kind: 'owners', owners: owners.rows.map((o) => o.name || o.accountId), team: members.teamName || 'the owning team' },
    });
  }

  // R6 AGE
  const ageDays = Math.floor((now.getTime() - reviewedMs) / DAY);
  if (ageDays > cfg.reviewAgeDays) {
    findings.push({ rule: 'AGE', severity: 'REVIEW', evidence: { kind: 'age', reviewedAt: reviewed.at, source: reviewed.source, ageDays, limitDays: cfg.reviewAgeDays } });
  }

  const all = finalize(findings);
  const active = all.filter((f) => f.severity === 'UNKNOWN' || !dismissed.has(f.id));
  const rank = (s) => active.some((f) => f.severity === s);
  const verdict = rank('STALE') ? 'STALE' : rank('UNKNOWN') ? 'UNKNOWN' : rank('REVIEW') ? 'REVIEW' : 'TRUSTED';
  return {
    verdict, findings: active, dismissed: all.filter((f) => f.severity !== 'UNKNOWN' && dismissed.has(f.id)),
    staleCount: active.filter((f) => f.severity === 'STALE').length, reviewedAt: reviewed.at, reviewedSource: reviewed.source,
  };
}

/** Lozenge label for the byline and the health table. */
export const verdictLabel = (r) => (r.verdict === 'STALE' ? `STALE (${r.staleCount})` : r.verdict === 'REVIEW' ? 'REVIEW DUE' : r.verdict);
