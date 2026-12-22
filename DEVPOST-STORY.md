**Still True is a Confluence app that finds the steps in a runbook that finished Jira work has made wrong, shows the evidence, and lets a person apply the fix.**

A runbook is the page of instructions an on-call engineer follows during an outage.

## What goes wrong today?

A team removes a server and closes the Jira ticket. The runbook in Confluence still says to use that server. Nobody finds out until an engineer follows the page at 3 a.m.

An Atlassian Community post describes it: "Step 3 referenced a service that had been renamed eight months ago. Step 6 pointed to an internal tool the team had deprecated." Page-age reminders miss this, because a page edited last week can be wrong and a two-year-old page can be right.

## Who uses it?

Site reliability, platform and on-call software teams that keep runbooks in Confluence and track changes in Jira.

## What does the engineer see?

A status at the top of the Confluence page: **TRUSTED**, **REVIEW DUE**, **STALE** or **UNKNOWN**. Opening it shows two quotes side by side: the runbook step, and the Jira item that contradicts it. If the escalation contact is no longer on the owning team, that is flagged too.

## How does it know a step is wrong?

Six fixed rules in plain JavaScript, with no AI model in the verdict. The main rule looks for Jira work that finished after the page was last reviewed, describes a change such as a rename or removal, and names something the step also names. The other rules check the escalation contact, the page owner, flags from responders, the amount of change since the review, and the review's age.

If the data needed for a check is missing, the page reads UNKNOWN. It never defaults to TRUSTED.

## How does the page get fixed?

- When Jira says "Replace A with B", Still True suggests that exact replacement.
- A person clicks **Apply**. The app changes only that name, saves a new Confluence page version, and writes a receipt.
- Receipts are linked by hash, so a later edit or deletion shows up when the chain is verified.
- When a Jira item moves to Done, the app comments on it with the runbook and step it affects.

## What is it built with?

- **Atlassian Forge:** a Confluence byline item for the page status, a global page called Runbook Health, Forge storage, and a trigger on Jira issue updates. The app makes no external network calls.
- **Teamwork Graph:** five queries run as the person viewing the page. They return Jira work for the mapped projects, current team members, page owners, and the links between teams and spaces in both directions. Team membership is what tells Still True that an escalation contact has left.
- **Rovo agent:** answers "Can I trust this runbook?" and can propose a fix for a person to apply.
- **Atlassian MCP server:** offers two read-only checks, so an AI on-call assistant can check a runbook before following it.
- **Confluence and Jira REST APIs:** read pages, save approved edits and post comments.

## Architecture

![Still True architecture](https://raw.githubusercontent.com/kaverimeshram/still-true/master/docs/architecture.png)

Teamwork Graph supplies the facts on the left and Confluence supplies the runbook steps. The rules engine turns them into one of four verdicts, shown on the page itself. A fix is stored as a proposal until a person applies it, and the edit touches one name inside the page.

## Why Teamwork Graph is essential here

Remove Teamwork Graph and there is no verdict. One query says what work finished, one says who is on the owning team today, one says who owns the page, and two connect teams to their spaces and Jira projects. The answer needs all of them joined: "this step names a server that PAY work retired, and the person it tells you to call is no longer on the team." If a graph read comes back empty where data is expected, the page says UNKNOWN.

## What has been tested?

93 automated tests run the rules, the page editor, the Rovo actions and the interface code. On a live Atlassian site, an approved rewrite saved a new page version and the page returned to TRUSTED, and a Jira item moved to Done received its comment.

## How can I try it?

1. Install Still True on Confluence and on Jira using the two install links.
2. Open **Runbook Health** from the Apps menu, choose **Demo**, then **Set up demo**. It creates six labelled sample runbooks.
3. Open **Payments DB failover** and click its STALE status to see both quotes.
4. In a mapped Jira project, create "Replace kafka-old-01 with kafka-prod-02" and move it to Done. Then open that item to see the comment.

Source code: https://github.com/kaverimeshram/still-true
