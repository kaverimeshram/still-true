# Still True

**Is this runbook still true? Checked against what shipped and who is still here.**

Before anyone follows a Confluence runbook at 3 a.m., Still True checks every step against the Jira work finished since the page was last reviewed and against who is on the owning team today. It quotes the contradiction on both sides, offers the fix, and leaves the decision to a person. Built on Atlassian Forge for Confluence, with Teamwork Graph, a Rovo agent and an MCP server.

## What a responder sees

The byline under the page title reads **STALE (3)**, **REVIEW DUE**, **TRUSTED** or **UNKNOWN**. Open it and every finding sits in two columns:

| The runbook says | What the graph says |
|---|---|
| Step 3: Pause connections on `pgbouncer-01` then promote the replica | PAY-1 "Remove pgbouncer-01 from payments path", done 2026-12-21 |
| Step 5: Watch the dashboard `Payments Worker Health` | PAY-2 "Rename Payments Worker Health dashboard to svc-payments-consumer", done 2026-12-21 |
| Escalation: @Priya Nair | Priya Nair is not a member of SRE On-call |

A rename carries its replacement, so **Apply suggestion** rewrites exactly that token, bumps the page version and writes a receipt. **Mark verified** (after ticking "I reviewed every step") starts a new review period. **Flag a step** lets the next responder warn the one after them.

## Six rules, no model in the verdict

| Rule | Verdict | Fires when |
|---|---|---|
| Step contradicted | STALE | a step names a token (inline code, hostname, URL path, kebab or snake identifier) that a Done work item with a change verb (rename, remove, deprecate, decommission, migrate, replace, retire, sunset, delete) names as its subject, finished after the last review |
| Escalation gone | STALE | an @mentioned person in the escalation section is not on the owning team |
| Responder flag | STALE | someone flagged a step after the last review and nobody has verified since |
| Owner gone | REVIEW | none of the page owners is on the owning team |
| Churn | REVIEW | fifteen or more work items finished since the review |
| Age | REVIEW | the review is older than 180 days |

Whole-token matching means `pgbouncer-01` never fires on `pgbouncer-011` or `my-pgbouncer-01`, a rename finished before the review never fires, and the new name in "Rename A to B" never contradicts a page that already says B. Thresholds are per space.

**UNKNOWN is a first-class answer.** When a graph read errors, or returns no rows where the space configuration expects some (a missing scope answers 200 with nothing), the page reads UNKNOWN with the numbered admin steps to fix it. Silence is never folded into TRUSTED.

## Teamwork Graph does the reading

Still True is a Confluence-only app. Jira work, team membership and page ownership all come through Teamwork Graph, read as the viewing user:

- `jiraSpaceWorkItems` for the work in the mapped Jira projects: key, summary, status category, resolved date and link, so no Jira install is needed
- `atlassianTeamMembers` for who is on the owning team now
- `confluencePageOwners` for who owns the page
- `atlassianTeamsBySpace` and `spacesByAtlassianTeam` to pick the owning team and its Jira projects in Settings

Every read runs as the person looking at the page, so nobody sees a ticket, team or runbook they cannot open. No data leaves Atlassian: the app declares no external egress.

## Fixes need a person, and leave proof

- A fix is a stored proposal. **Apply** is a human click; the page changes only then, through the Confluence v2 page update as that user, with the version incremented.
- Removals have no replacement to guess, so the suggestion marks the step in bold next to the original token and the finding stays until someone verifies or dismisses it with a reason.
- Every fix, flag, dismissal, rejection and verification is a SHA-256 hash-chained receipt: sequence, previous hash, actor, page version, payload digest. **Verify chain** in Runbook Health re-hashes the whole ledger and names the first receipt that was edited or removed.

## Rovo agent and MCP

The **Still True** Rovo agent calls `check-runbook` before it says anything about a runbook, quotes the evidence, speaks to safety only from a verdict computed at that moment, and files fixes through `propose-fix`, which stores a proposal and never edits the page.

The same two read-only checks, `check-runbook` and `list-stale-runbooks`, are an MCP server (`rovo:mcp`). An AI on-call agent in Rovo Dev or any MCP client asks Still True before it executes a step, gets STALE with the quoted contradiction, and stops to ask a human.

## Runbook Health

One page for the whole site: every labelled runbook sorted by severity with its linked Jira projects, top finding, review date and owner; per-space settings (team, Jira projects, age and churn thresholds, space admins only); the receipt chain; and a one-click **Set up demo**.

## Try it in five minutes

1. Install Still True on a Confluence site (Rovo-enabled sites work as they are).
2. Open Runbook Health (Apps menu), Demo tab, press **Set up demo**. One click creates the SRE space, six labelled runbooks, and a labelled demo dataset: the PAY project with 30 work items (14 Done) and the SRE On-call team. Nothing to paste, no ids, no tokens.
3. The Runbooks tab now reads four STALE and two TRUSTED. Open **Payments DB failover**: the PAY work items are quoted beside the steps they contradict and the escalation contact is outside the team.
4. Press **Apply suggestion** on a rename, then ask the Still True agent in Rovo "Which runbooks in SRE are stale?".
5. On live data: a space admin maps any space to its Jira projects and owning team in the Settings tab; the same rules then read Teamwork Graph as the viewing user. `node seed/jira-seed.mjs` seeds a real PAY project, and a work item you finish yourself ("Replace acm-prod with acm-pca-prod") is quoted beside the step it contradicts. **Reset demo** removes the demo pages and dataset and restores the space settings that were there before.

## Build and verify

Node 24 and Forge CLI 16.

```
npm ci
npm test                      # unit, flow and manifest tests over a fake Confluence and Teamwork Graph site
node scripts/forge-lint-local.mjs   # the Forge CLI's own manifest, scope and handler linters
```

The rule engine (`src/truth/engine.js`) is pure and deterministic; the ADF reader and editor (`src/truth/adf.js`) touch only the token they are asked to change; orchestration, storage and Confluence calls are in `src/truth/runbooks.js`, `src/core/store.js` and `src/core/confluence.js`.
