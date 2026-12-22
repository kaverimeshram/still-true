// Shared UI Kit pieces for the byline popup and the Runbook Health page.
import React from 'react';
import { Text, Lozenge, Stack, Inline, Box, Strong, Code, xcss } from '@forge/react';

// User-typed text shown on one line (notes, reasons, summaries). Bidi and control
// characters would reorder or split what a reviewer reads, so each is shown as a
// visible \uXXXX escape. Line breaks become spaces. Stored records are untouched.
const SPOOF = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f··؜᛫‎‏‧‪-‮⁦-⁩∙⋅⸱・･]/g;
export const safeText = (s) => String(s ?? '')
  .replace(/[\t\n\v\f\r\u2028\u2029]/g, ' ')
  .replace(SPOOF, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export const day = (iso) => (iso ? new Date(iso).toISOString().slice(0, 10) : 'n/a');

export const VERDICT = {
  STALE: 'removed', UNKNOWN: 'moved', REVIEW: 'inprogress', TRUSTED: 'success',
};
export const SEVERITY = { STALE: 'removed', REVIEW: 'inprogress', UNKNOWN: 'moved' };

export const verdictLozenge = (verdict, label) => (
  <Lozenge appearance={VERDICT[verdict] || 'default'} isBold>{label || verdict}</Lozenge>
);

export const card = xcss({
  borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width',
  borderRadius: 'border.radius', padding: 'space.150', width: '100%',
});
const side = xcss({ padding: 'space.100', width: '50%', backgroundColor: 'color.background.neutral' });

export const RULE_TITLE = {
  STEP_CONTRADICTED: 'A step names something that has since changed',
  ESCALATION_GONE: 'Escalation contact is no longer on the team',
  RESPONDER_FLAG: 'A responder flagged this step',
  OWNER_GONE: 'No page owner is on the owning team',
  CHURN: 'Heavy change since the last review',
  AGE: 'Review is overdue',
  UNKNOWN: 'Could not check',
};

export const SOURCE_LABEL = {
  graph: 'live Jira via Teamwork Graph',
  'jira-event': 'live Jira event',
  demo: 'demo dataset stored in Still True',
};
const via = (e) => (SOURCE_LABEL[e.source] ? ` [source: ${SOURCE_LABEL[e.source]}]` : '');

/** Right-hand quote: what shipped, who left, who flagged. */
export function evidenceText(f) {
  const e = f.evidence;
  switch (f.rule) {
    case 'STEP_CONTRADICTED': return `${e.key} "${safeText(e.summary)}" done ${day(e.doneAt)}${via(e)}`;
    case 'ESCALATION_GONE': return `${safeText(e.name || e.accountId)} is not a member of ${safeText(e.team)}${via({ source: e.source === 'graph' ? 'graph' : e.source })}`;
    case 'RESPONDER_FLAG': return `"${safeText(e.note)}" flagged ${day(e.at)} by ${safeText(e.accountId)}`;
    case 'OWNER_GONE': return `Page owner(s) ${safeText((e.owners || []).join(', ') || 'none')} not in ${safeText(e.team)}`;
    case 'CHURN': return `${e.count} work items finished since ${day(e.since)} (limit ${e.threshold}): ${e.top.join(', ')}`;
    case 'AGE': return `Last reviewed ${day(e.reviewedAt)} (${e.source}), ${e.ageDays} days ago, limit ${e.limitDays}`;
    default: return safeText(e.detail || '');
  }
}

/** Left quote and right quote side by side, both verbatim. */
export function FindingBody({ f }) {
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={SEVERITY[f.severity] || 'default'}>{f.severity}</Lozenge>
        <Strong>{RULE_TITLE[f.rule] || f.rule}</Strong>
      </Inline>
      {f.rule === 'UNKNOWN' ? (
        <Stack space="space.050">
          <Text>{evidenceText(f)}</Text>
          {f.evidence.fix ? <Text>Fix: {safeText(f.evidence.fix)}</Text> : null}
        </Stack>
      ) : (
        <Inline space="space.100" alignBlock="stretch">
          <Box xcss={side}>
            <Stack space="space.050">
              <Text><Strong>The runbook says</Strong></Text>
              <Text>{f.step ? `${safeText(f.step.label)}: ${safeText(f.step.text)}`.slice(0, 280) : 'Whole page'}</Text>
            </Stack>
          </Box>
          <Box xcss={side}>
            <Stack space="space.050">
              <Text><Strong>What the graph says</Strong></Text>
              <Text>{evidenceText(f)}</Text>
            </Stack>
          </Box>
        </Inline>
      )}
      {f.suggestion?.basis === 'rename' ? (
        <Text>Apply rewrites <Code>{safeText(f.suggestion.before)}</Code> to <Code>{safeText(f.suggestion.after)}</Code> in this step, as {safeText(f.evidence.key)} says, and saves a new page version with a receipt.</Text>
      ) : null}
      {f.suggestion?.basis === 'annotate' ? (
        <Text>{safeText(f.evidence.key)} names no replacement for <Code>{safeText(f.suggestion.before)}</Code>, so Apply marks the step instead of rewriting it: <Code>{safeText(f.suggestion.after)}</Code>. A person then writes the real change.</Text>
      ) : null}
    </Stack>
  );
}

export const adminSteps = (
  <Stack space="space.050">
    <Text>1. Ask a site admin to open Atlassian Administration, then Apps, then Still True.</Text>
    <Text>2. Grant every Teamwork Graph scope the app lists (Confluence pages and spaces, Jira work items and projects, users, teams).</Text>
    <Text>3. Wait about a minute, then re-check. Until then Still True reports UNKNOWN, never TRUSTED.</Text>
  </Stack>
);
