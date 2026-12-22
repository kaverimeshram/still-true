# Devpost submission: Still True (Codegeist 2026)

Category: Apps for Software Teams
Bonus targets: Teamwork Graph, Best Agents, MCP, Marketplace

## Project name
Still True: runbook truth checked against what shipped

## Tagline
Finds the runbook step your last Jira change made wrong, and the escalation contact who already left.

## Inspiration
Every on-call team has the runbook that sent someone to a host that no longer exists. An Atlassian Community post describes it exactly: "Step 3 referenced a service that had been renamed eight months ago. Step 6 pointed to an internal tool the team had deprecated. The escalation path at the bottom listed two people who had since left." On r/sre, a disaster recovery runbook was wrong after "11 months since anyone updated". Teams answer with calendar reminders and stale-page finders that look at page age. Age is not truth. The truth is in Jira, where the rename, the removal and the decommission already happened, and in the team directory, where the escalation contact already left. Still True reads those two places and tells the responder before the incident does.

## What it does
Still True is a Forge app for Confluence. It checks every step of a runbook against the Jira work finished since the page was last reviewed and against who is on the owning team now, then quotes the contradiction and offers the fix for a human to approve.

- A byline on every page: STALE (2), REVIEW DUE, TRUSTED or UNKNOWN. Open it and each finding shows two quotes side by side: the runbook step, and the Jira work item (key, summary, done date) or the team that no longer includes the escalation contact.
- Six deterministic rules, no model in the verdict: step contradicted by a Done work item with a change verb, escalation contact gone, responder flag, page owner gone, churn since the review, review age. Matching is whole-token, so a rename finished before the review, a token inside an unrelated word, or the new name in "Rename A to B" never fires.
- UNKNOWN is a real answer. When the Teamwork Graph is silent (a scope not granted answers HTTP 200 with no rows) the page reads UNKNOWN with numbered admin steps, never TRUSTED.
- One-click fixes a person approves. A rename carries its replacement, read from the Jira item ("Rename A to B", "Migrate from A to B", "Replace A with B", "A -> B", or a matching description line): Apply suggestion rewrites only that token through the Confluence v2 page update as the user, saves a new page version, writes a receipt, and the lozenge reads TRUSTED on the next check. Mark verified (with "I reviewed every step") starts a new review period.
- Jira answers on the item. When a work item moves to Done, a Jira trigger re-checks the runbooks that name its tokens and posts one comment on the item: the runbook, the step and a link to the page. Repeats never post twice.
- Every finding says where it came from: live Jira through Teamwork Graph, a live Jira event, or the demo dataset.
- Hash-chained receipts for every fix, flag, dismissal, rejection and verification, with a one-click Verify chain that names the first receipt that was edited or removed.
- Runbook Health: all labelled runbooks sorted by severity with linked Jira projects, top finding, review date and owner, plus per-space settings, the receipt chain and a one-click Set up demo.
- A Rovo agent that checks before it answers and proposes fixes only as stored proposals, and an MCP server so an AI on-call agent asks Still True before it executes a step.

## How we built it
Atlassian Forge throughout: Confluence content byline item with dynamic properties for the lozenge, a UI Kit native global page, Forge KVS for configuration, receipts, flags and proposals, a Rovo agent with three actions, and a rovo:mcp module exposing the two read-only checks. Jira work, team membership and page ownership come from Teamwork Graph curated queries (jiraSpaceWorkItems, atlassianTeamMembers, confluencePageOwners, atlassianTeamsBySpace, spacesByAtlassianTeam) called as the viewing user, and a Jira trigger module (avi:jira:updated:issue) closes the loop on the work item. Nothing leaves Atlassian: no external call. The rule engine is pure JavaScript; the ADF reader and editor rewrite exactly one token and leave every other node of the page alone. Tests drive the real resolver, Rovo handlers and byline over a fake Confluence and Teamwork Graph site, and a mutation pass confirmed that breaking each rule turns tests red.

## Teamwork Graph
What the graph read does, exactly. Five curated queries, all called as the viewing user, so a person only sees tickets, teams and runbooks they can open:
- jiraSpaceWorkItems returns the work of the mapped Jira projects: key, summary, status category, resolved date, link. A Done item with a change verb that names a step's token after the last review makes the step STALE.
- atlassianTeamMembers returns who is on the owning team now. Team membership is a correctness rule: an @mentioned escalation contact who is not on the team makes the step STALE (escalation gone), and a page none of whose owners is on the team reads REVIEW (owner gone).
- confluencePageOwners returns who owns the page, which feeds the owner rule.
- atlassianTeamsBySpace and spacesByAtlassianTeam link a Confluence space to its team and the team to its Jira projects, which is how Set up demo finds live data on a site and how Settings fills its pickers.
A scope the admin has not granted answers HTTP 200 with no rows. Still True treats an empty answer where the configuration expects rows as UNKNOWN and says which read was silent, so missing graph data never becomes TRUSTED.

## Challenges we ran into
- Making silence safe: a Teamwork Graph scope that is missing or toggled off returns rows omitted, not an error, so every read the configuration expects is checked for emptiness and reported as UNKNOWN.
- Fixes that do not argue with themselves: after "Rename A to B" is applied the page says B, and B must not contradict it. The engine matches only the subject of a change and never its target.
- Editing a page without damaging it: a removal has no replacement to guess, so the suggestion appends a bold marker next to the untouched token, and the finding stays until a human verifies or dismisses it with a reason.

## Accomplishments that we're proud of
- A complete loop inside the tools teams already use: a quoted contradiction, a one-click approved fix, a verified receipt, and the same check available to an AI agent over MCP.
- Verdicts a responder can trust at 3 a.m. because every one carries its evidence on both sides and its own computation time.
- A demo that is not a hardcoded path: create your own Jira work item that names a runbook token, move it to Done, and Still True comments on your item with the runbook, the step and a link.

## What we learned
- Page age finds the neglected runbook. Jira and the team directory find the wrong one.
- The Teamwork Graph curated queries are enough to read work, teams and ownership as the user, with no export.
- A verified receipt is only worth something if the next check refuses to be fooled by it, so a new contradicting work item after the receipt turns the page STALE again.

## What's next
- More change verbs and token kinds per team.
- Slack and email nudges for pages that turn STALE.

## Built with
Atlassian Forge, Confluence, Jira, Teamwork Graph, Rovo agents, rovo:mcp, UI Kit, Forge KVS, Confluence REST API v2, JavaScript

## Try it / judge instructions
- Installation link: https://developer.atlassian.com/console/install/3202e656-3a89-4243-ba8d-8c61536e5427?signature=AYABeCrxfFqCTnuQHdrx%2BrTRjOoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBA6hTAYU5coIP0SeZtBdmtgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE9by7QFoYYCUwFL2AIBEIA78AmzTKrT6SIrPOFASwI3YGIl2HRF7tHUb%2BpoVWLOJXDAhw%2FjSpaiBn%2F5TttzNbo%2BknyKm1EH6D%2BJYnAAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgF%2FzNh4l902j9EvVU%2FHSt%2BtAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjgB3HJ5iwC4g9IO6AgEQgDv9YC7VnQpjzj9z9EojMxVWbIRGG0rcw1w4rLbikICsmYIxz56CkLuQkNQeETFC1eHMEcVPK3me8wP9ZwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZwyCrO%2FnTRVesS9GOKne20AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzY7qn%2FlzDIwuC%2FGH8CARCAO66LhDYNcbbBLkTr6XrRjI47t4zfrhYC9J6pNswoG4a7iOi7rGTawU9T%2BkoXZacst2j2xBguymil%2FLjVAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAafFv75s6w7cgelRKrpgbf%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJOxzbxL%2FcBkb1cN%2BqoBV%2Fx5p%2BWDx50n9O3PHyjH42ag6dFUMDWpKH8jCVocEI%2F%2B7mDOB3B9zl1emny3IIwBFbpRJs%3D&product=confluence
- Installation link for Jira on the same site (turns on the Jira Done comment): https://developer.atlassian.com/console/install/3202e656-3a89-4243-ba8d-8c61536e5427?signature=AYABeCrxfFqCTnuQHdrx%2BrTRjOoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBA6hTAYU5coIP0SeZtBdmtgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE9by7QFoYYCUwFL2AIBEIA78AmzTKrT6SIrPOFASwI3YGIl2HRF7tHUb%2BpoVWLOJXDAhw%2FjSpaiBn%2F5TttzNbo%2BknyKm1EH6D%2BJYnAAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgF%2FzNh4l902j9EvVU%2FHSt%2BtAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjgB3HJ5iwC4g9IO6AgEQgDv9YC7VnQpjzj9z9EojMxVWbIRGG0rcw1w4rLbikICsmYIxz56CkLuQkNQeETFC1eHMEcVPK3me8wP9ZwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZwyCrO%2FnTRVesS9GOKne20AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzY7qn%2FlzDIwuC%2FGH8CARCAO66LhDYNcbbBLkTr6XrRjI47t4zfrhYC9J6pNswoG4a7iOi7rGTawU9T%2BkoXZacst2j2xBguymil%2FLjVAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAafFv75s6w7cgelRKrpgbf%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJOxzbxL%2FcBkb1cN%2BqoBV%2Fx5p%2BWDx50n9O3PHyjH42ag6dFUMDWpKH8jCVocEI%2F%2B7mDOB3B9zl1emny3IIwBFbpRJs%3D&product=jira
- Site admin: approve the Teamwork Graph scopes listed on the install screen (Atlassian Administration, Apps, Still True shows them afterwards).
- Rovo: confirm Rovo is enabled on the site, then open Rovo chat and pick the Still True agent.
- MCP: Atlassian Administration, Connected apps, Still True, enable external tools to call the MCP server from outside Atlassian.
- Open the Runbook Health page (Apps menu), Demo tab, press Set up demo. One click creates the SRE space and six labelled runbooks. Where a team linked to the space owns the Jira project PAY, the runbooks read live Jira and the team through Teamwork Graph; otherwise the stored demo dataset (the PAY project with 30 work items and the SRE On-call team) is the one-click seed. The setup message and each finding name the source. Nothing to paste, no ids, no tokens. The Runbooks tab then reads four STALE and two TRUSTED.
- On live data, a space admin maps a space to real Jira projects and the owning team in the Settings tab (team ARI and numeric project id are accepted directly); the same rules then read Teamwork Graph. node seed/jira-seed.mjs seeds a real PAY project with your own site credentials. Reset demo removes the demo pages and dataset and restores the previous space settings.
- Open Payments DB failover: STALE with the contradicting PAY work items quoted beside steps 3 and 5 and the escalation contact outside the team.
- Make it fail yourself: create a PAY work item "Replace kafka-old-01 with kafka-prod-02" in Jira and move it to Done. Open the item: Still True has commented with the runbook (Kafka consumer lag), the step and a link to the page.
- Rovo: ask "Can I trust the Kafka consumer lag runbook?" then "propose replacing kafka-old-01 with kafka-prod-02". The proposal waits in the Still True popup for a person to apply or reject.

## Video
150 seconds, script in DEMO_SCRIPT.md.

## Forge capabilities used
confluence:contentBylineItem (dynamicProperties), confluence:globalPage, trigger (avi:jira:updated:issue), rovo:agent, action (3), rovo:mcp, app.rovo metadata, Forge KVS, Teamwork Graph read scopes, Runs on Atlassian eligible (no external egress, no licensing block).
