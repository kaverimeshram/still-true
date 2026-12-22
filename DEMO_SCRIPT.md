# Still True demo script (150 seconds)

Voice: one human, plain. Screen: captions on. Demo data is fictional and labelled DEMO in the pages. Record against a site where Set up demo has just run. Where a team linked to the space owns PAY, the PAY work items and the SRE On-call team are read live through Teamwork Graph and every finding carries that source label; otherwise they come from the labelled demo dataset. The escalation contact is not on the team.

Pre-roll setup: tab 1 Confluence page "Payments DB failover"; tab 2 Runbook Health; tab 3 Jira PAY board; tab 4 Rovo chat with the Still True agent; tab 5 an MCP client (Rovo Dev or MCP Inspector) with Still True connected.

| Time | Screen | Voice |
|---|---|---|
| 0:00 | Confluence, "Payments DB failover", 02:14 on the clock overlay. Byline reads STALE (3). | "It is 2:14 a.m. The database is down and this is the runbook. It would have sent you to a host that no longer exists." |
| 0:15 | Open the byline. Step 3 beside PAY-1 "Remove pgbouncer-01 from payments path", Done. Step 5 beside PAY-2, the dashboard rename. Escalation: the on-call contact is not in SRE On-call. Overlay the Community quote: "Step 3 referenced a service that had been renamed eight months ago." | "Still True checks every step against what shipped in Jira since the last review, and who is still on the team. Both quotes, side by side." |
| 0:35 | Runbook Health tab: six runbooks sorted by severity, four STALE, two TRUSTED. | "Across the site: six runbooks, four stale, each with its top finding and owner." |
| 0:45 | Diagram overlay, three reads: jiraSpaceWorkItems, atlassianTeamMembers, confluencePageOwners. Settings tab shows the mapped team and PAY. | "Teamwork Graph does the reading, as the person looking. Read as the viewer, no egress. The rules are deterministic. When the graph is silent, the page says UNKNOWN, never trusted." |
| 1:00 | Open "TLS certificate rotation": STALE (1), step 1 letsencrypt-staging beside PAY-4. Click Apply suggestion: "Applied. Page is now version 2; receipt #1." Show page history v2. Tick "I reviewed every step", click Mark verified: lozenge TRUSTED. | "The rename carries its replacement. One approved click rewrites that token, bumps the page version and writes a receipt. Then a human attests: I reviewed every step. Trusted." |
| 1:25 | Rovo chat: "Can I trust the Kafka consumer lag runbook?" Answer quotes PAY-3, kafka-old-01, STALE. Then: "propose replacing kafka-old-01 with kafka-prod-02". Switch to the Kafka page byline: the open proposal with Apply and Reject. | "The agent checks before it answers and quotes the evidence. It can propose, never edit. The proposal waits for a person." |
| 1:45 | MCP client: tool list shows check-runbook and list-stale-runbooks. Call check-runbook for Payments DB failover before step 2. Result STALE with the quoted contradiction. The AI agent replies: "Runbook is stale. Stopping to ask a human." | "Same check over MCP. An AI on-call agent asks before it executes a step, gets STALE, and stops." |
| 2:00 | Jira PAY board : create "Replace kafka-old-01 with kafka-prod-02", move to Done. Reload the item: Still True has commented with the Kafka consumer lag runbook, step 2 and a link to the page. | "Make it fail yourself. Ship one change, and the work item itself tells you which runbook step it just made wrong." |
| 2:15 | Runbook Health, Receipts tab, click Verify chain: "Chain verified: 3 receipts". End card: Still True. | "Every fix, flag and verification is a hash-chained receipt. Still True. Check the runbook before the runbook checks you." |

Word count budget: about 330 spoken words. If the cut runs long, drop the Rovo proposal sentence first, then the Runbook Health beat.

Keys checked against the live PAY project (Jira REST, 2026-12-22): PAY-1 Remove pgbouncer-01 from payments path, PAY-2 Rename Payments Worker Health dashboard to svc-payments-consumer, PAY-3 Decommission kafka-old-01, PAY-4 Migrate cert issuer from letsencrypt-staging to acm-prod, all Done. The Set up demo dataset uses the same keys and summaries.

The cut film (film/still-true-demo-novo.mp4, narration lines with timestamps in film/VO-FINAL.md) follows a shorter order: stakes, Runbook Health list, byline with the quoted contradiction, Jira PAY board, rules, Apply suggestion and Mark verified with receipts, Verify chain, Rovo agent answer.

Capture checklist
- Receipts: fix-applied (TLS), verified (TLS), then the Verify chain click shows 3 only if the Kafka proposal was not decided on camera; adjust the on-screen count to what the site shows.
- The pgbouncer-01 and dashboard findings read STALE because both PAY items were finished after each page's Last reviewed date; never edit those dates on camera.
- Show Rovo chat with the Still True agent selected; show the MCP client tool list before the call.
- No prize amounts in captions or voice.
