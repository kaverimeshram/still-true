# Still True: live shot list (fresh judge-like site)

Site: https://stilltrue-review.atlassian.net (Confluence + Jira Software, free plan, signed in as the entry owner's Devpost account). The app was installed from the public share links exactly as a judge installs it.

The site is left freshly set up (TLS certificate rotation at version 1, unapplied). To re-arm after a take: Runbook Health, Demo tab, Reset demo, then Set up demo; page ids change after Reset, so open the pages from Spaces, SRE. For the Jira shot, create a new item (PAY-2); PAY-1 already carries its comment.

## URLs
- Runbook Health: https://stilltrue-review.atlassian.net/wiki/apps/3202e656-3a89-4243-ba8d-8c61536e5427/cdfcbe21-43c7-49e7-93b1-a9c826e6dd3b/runbook-health
- TLS certificate rotation: https://stilltrue-review.atlassian.net/wiki/spaces/SRE/pages/295211
- Kafka consumer lag: https://stilltrue-review.atlassian.net/wiki/spaces/SRE/pages/295207
- Jira item with the Still True comment (already captured): https://stilltrue-review.atlassian.net/browse/PAY-1
- Developer-console install pages: the Confluence link in JUDGE-INSTALL-LINK.txt and the Jira link in JUDGE-INSTALL-LINK-JIRA.txt (open from the files, do not show the signature on camera).

## Sequence
1. Install on camera. Open the Confluence link, press Get app, choose stilltrue-review.atlassian.net, Install. Repeat with the Jira link. The permission list on the first screen names Jira issue data, Confluence pages and spaces, and the Teamwork Graph reads.
2. Open the Runbook Health URL. Empty site: "No runbooks found". Press Set up demo. Banner reads: "Demo ready in space SRE (created): 6 runbook(s) created ... Reading the demo dataset stored in Still True". Open Runbooks: ALL (6), STALE (4), TRUSTED (2); the Linked Jira column reads "PAY (demo data)".
3. Press Details on TLS certificate rotation. Panel quotes step 1 ("Request a new certificate from the issuer letsencrypt-staging.") and PAY-4 "Migrate cert issuer from letsencrypt-staging to acm-prod" with the label "[source: demo dataset stored in Still True]". It says what Apply will do.
4. Open the TLS page. Byline lozenge reads "STALE (1)". Click it. Press Apply suggestion. Panel flips to TRUSTED with "Applied. Page is now version 2; receipt #1." Hold on the page: step 1 now reads "Request a new certificate from the issuer acm-prod." Page history shows version 2, "Still True: letsencrypt-staging -> acm-prod (step 1)".
5. Open Kafka consumer lag. Click the lozenge. PAY-3 names no replacement, so the panel says Apply marks the step instead of rewriting it. Show that sentence.
6. Jira: create a Task in project Payments (PAY) titled "Replace kafka-old-01 with kafka-prod-02 for the payments consumer group". Move it to Done. Within about a minute the item shows a Still True comment: "closing this item made a runbook step wrong", linking Kafka consumer lag (space SRE), Step 2, with the fix "change it to kafka-prod-02". Click the link: it opens the page.

## Captured proof for each shot (same site)
- Screens: /Users/kamal/codegeist-stilltrue/evidence/outside-org/01-runbook-health-fresh-site.png through 10-jira-PAY-1-still-true-comment.png
- Page read-back after Apply: /Users/kamal/codegeist-stilltrue/evidence/outside-org/live-apply-rewrite-TLS-stilltrue-review.json
- Jira comment read-back: /Users/kamal/codegeist-stilltrue/evidence/outside-org/jira-done-comment-PAY-1-stilltrue-review.json
- Installations: /Users/kamal/codegeist-stilltrue/evidence/outside-org/forge-install-list.txt

## Live data variant (entry owner's dev site)
Site https://one-atlas-d4p4w.atlassian.net, Runbook Health and the TLS page 3473476 / Kafka page 3440755 there read live Jira and the SRE On-call team through Teamwork Graph. Banner: "Source: live Jira work items and Atlassian Teams membership, read through Teamwork Graph as you." Findings carry "[source: live Jira via Teamwork Graph]". The Jira comment on PAY-32 (comment 84920) links the Kafka page. Proof files: evidence/live-first-setup.txt, evidence/jira-done-comment-PAY-32.json, evidence/live-apply-rewrite-TLS.json.
