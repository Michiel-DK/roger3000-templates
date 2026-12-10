# Alert when a lead waits too long, counted in business hours (n8n template)

## What it does

Every 15 minutes it reads your leads from a Google Sheet and counts how long each lead without a reply has waited, in business hours only: your opening hours per day, closed days and holidays.
When a lead passes your limit (2 business hours by default), it posts one message to a Slack channel and writes one line to a report tab.
The report tab is also its memory: a `lead_id` that is already in it gets no second alert. So you hear about each late lead once, with these exceptions:
- A run that fails part-way (Slack or the sheet down) writes no report line, so the next run alerts the same leads again. If the report write keeps failing (a renamed tab, lost access), the same leads are posted every 15 minutes until it works.
- The memory is the `lead_id` alone. A lead whose id is changed after its alert is alerted again, and an id used again for a new lead is never alerted. Give each lead its own id, and format the column as plain text if ids have leading zeros (`007`).
- Two runs at the same time (a manual run during a scheduled one) can both alert the same lead.

It differs from [template 8293](https://n8n.io/workflows/8293), which also reads unanswered leads from a Google Sheet: as we read it on 23 Nov 2026, 8293 compared the time with a fixed 15 minutes on the clock and kept no record of past alerts. This one counts only business hours and remembers who was alerted.

## Accounts

- A Google account with the sheet, connected in n8n as a Google Sheets credential (OAuth). The same credential goes in the three Sheets nodes.
- A Slack workspace, connected in n8n as a Slack credential, with access to the channel you name in Settings. Invite the Slack app to that channel (`/invite @your-app`); a private channel needs this, and the app needs the `chat:write` permission. If Slack answers `not_in_channel` or `channel_not_found`, this is the step to check.

Why Slack only: one channel needs one credential and no list of personal addresses to keep up to date. The owner's name is in the message. To e-mail instead, replace the Slack node with an e-mail node and keep the rest.

## Setup

1. Make a Google Sheet with two tabs:
   - `leads`, with the headers `lead_id`, `received_at`, `replied_at`, `owner` in the first row. Other columns may come before, between or after them, but `replied_at` must come before `owner`: the sheet sends no value for an empty last cell. One row per lead. Leave `replied_at` empty until someone replies. A fully empty row is skipped.
   - `alerts_sent`, fully empty: do not type headers. The workflow writes its first row: `alerted_at`, `lead_id`, `owner`, `received_at`, `waited_business_hours`, `limit_business_hours`, `slack_channel`. The times in it are written as text, such as `Tue 24 Nov 2026 14:30`.
2. Give the spreadsheet (File > Settings) the same time zone as `time_zone` in the **Settings** node. The workflow reads every date-time cell as a time in the **Settings** zone, so the two must match, or timestamps that Google Forms or `NOW()` write will be off by the difference. Nothing checks that they match.
3. Write times as date-time cells, or as text such as `2026-11-24 14:30` or `2026-11-24T14:30:00+01:00`. If Google Sheets turns what you typed into a date-time cell (it lines up on the right), it is read as a date-time cell, whatever the format. Text in other forms, such as `24/11/2026 14:30`, is refused, because the workflow does not guess the day and month order. A date-time cell at exactly 00:00 cannot be told from a date without a time and is refused: write 00:01.
4. Import the workflow. Pick your Google Sheets credential in **Read leads**, **Read alerted leads** and **Write report line**, and your Slack credential in **Post to Slack**.
5. Fill in **Settings**:
   - `sheet_url`: the sheet's link.
   - `leads_tab`, `report_tab`: the tab names, exactly as in the sheet. If you rename a tab, change it here too; otherwise the Sheets node stops with its own error.
   - `time_zone`: for example `Europe/London`.
   - `monday` to `sunday`: `09:00-17:30`, two ranges as `09:00-12:30, 13:30-18:00`, or `closed`.
   - `holidays`: dates as `YYYY-MM-DD`, separated by commas. The examples are England's bank holidays for the end of 2026 and New Year's Day 2027: replace them with yours.
   - `limit_business_hours`: the limit.
   - `slack_channel`: for example `#leads`.
6. Before you activate: answer or delete old leads. On the first run every unanswered lead over the limit is alerted at once, and a long list can hit Slack's rate limit part-way, after which the same leads are posted again on the next run.
7. Activate the workflow. To change how often it checks, edit **Every 15 minutes**.

What happens on bad input:
- A missing column, an empty `lead_id` or `owner`, a repeated `lead_id`, a time it cannot read, a date without a time, a reply before the lead came in, a lead or a reply more than 5 minutes in the future, or a bad setting (overlapping opening hours included) stops the run. The error names the column, the row and the fix, for example: `"received_at" in row 3 of the leads tab is "23/11/2026 10:00", which is not a date and time this workflow reads. Use a date-time cell or write 2026-11-24 14:30.`
- While a bad row is there, no alert goes out for any lead, even when the bad cell is in a row that is already answered. To be told about a stopped run, set an error workflow in the workflow settings.
- A bad setting is only found when the leads tab has rows.
- An empty `leads` tab ends the run quietly, with no error and no message.

## Trying it without the accounts

You cannot. The workflow has no Manual Trigger and no example data: it starts on its schedule and reads your sheet. Imported with no credentials, from the command line, on 10 Dec 2026 (Docker, no network, n8n 2.47.7, 2.49.7 and 3.4.1):
- the file has no `id` field, so each import gets a new id; `n8n list:workflow` prints it (id, then name);
- `n8n execute --id <that id>` stops with `Missing node to start execution` (exit 1);
- `n8n publish:workflow --id=<that id>` stops with `Cannot publish workflow: 4 nodes have configuration issues`, one line per node: `Missing required credential: googleSheetsOAuth2Api` for **Read leads**, **Read alerted leads** and **Write report line**, and `Missing required credential: slackApi` for **Post to Slack**.

What you can run without accounts is its counting code: the test command in the README runs this workflow's Code node on invented leads, without n8n.

## Not included

- An escalation to a second person after a longer wait. Copy the Code, Slack and report nodes with a higher limit and a second report tab to add one.
- Reading leads from a CRM. The sheet is the source; a CRM node in place of **Read leads** works only if it returns the same four fields.
- Opening hours that change by date (a summer timetable). Only a fixed week, plus holidays, is counted.
- Per-person Slack messages. The alert goes to one channel and names the owner as text; it does not notify them.
- Alerts sooner than the check interval: with a limit under 15 minutes, an alert can come up to 15 minutes late.

## Not tested

- **No real Google Sheet was read, and no real Slack message was sent.** The n8n runs used a copy of the workflow (not this file) in which the three Google Sheets nodes and the Slack node were replaced by Code nodes. Those Code nodes returned rows in the shape the Google Sheets node returns, with the times as serial numbers. A real run needs your own Google and Slack accounts.
- This exact file was imported into n8n 2.47.7 (Docker, no network, from the command line) on 30 Nov 2026 without an error, and into n8n 2.47.7, 2.49.7 and 3.4.1 on 10 Dec 2026 (see "Trying it without the accounts" above). It was not run, because it needs your accounts.
- Tested on n8n 2.47.7 (Docker, no network) with that copy:
  - one lead under the limit: no alert;
  - one lead over the limit: one alert and one report line;
  - one row with an unreadable time: the run stopped with the error that names it;
  - an empty leads tab: the run ended quietly.
- From the n8n source, not from a run:
  - that the Sheets node leaves out an empty last cell (which is why `replied_at` comes before `owner`);
  - that it writes the header row of an empty report tab;
  - that a header-only tab returns no rows.
- The report line is mapped by position from the leads that were alerted. That the Slack node returns one item per message, in input order, is read from the n8n source, not run against Slack.
- Daylight saving changes and holidays are covered by tests on the counting code (London, New York and Auckland), not by an n8n run. When the clocks go back, a time in the repeated hour is read as its first occurrence; when they go forward, a time in the skipped hour is moved forward by the gap.
