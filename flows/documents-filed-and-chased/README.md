# Documents filed, and who is late (n8n example flow, invented data)

File to import: [`workflow.json`](workflow.json). The tests: [`../../test/flows.test.js`](../../test/flows.test.js).

## What it does

A bookkeeping office asks its clients for the documents behind their bank lines (invoices, till slips). Clients upload them. Each client has a dossier manager: the person in the office who looks after that client's books. Every morning the flow:

1. reads four sources: the upload inbox (one row per upload: id, time, sender e-mail, file name, size), the client contacts in your CRM (administration id, contact, e-mail, dossier manager), the request log (the requests your office already sent, one row per client and period), and this flow's own filing and reminder log. If a source does not answer, the run stops and posts an alert (Slack): nothing is filed and no reminder is drafted. For a real read that fails, this needs each read node's On Error setting to pass the error on, which is not set in the file: as the file stands, a failed read ends the run with an n8n error and no alert;
2. files each new upload from a known client in that client's folder, `Clients/<administration>/<period>` (or `unsorted` when the client has no open period), once per upload id: an upload already in the flow's own log is not filed twice;
3. files nothing it should not: an upload of a file type it does not take goes to the client's dossier manager as a note, and an upload from an address that is not in the CRM goes to the office inbox as "not known". Nothing goes back to the sender;
4. works out who is late, in code: a request that is still open 6 days or more after the last request gets a reminder, once. At exactly 5 days it drafts nothing: it assumes that the workflow that sends your requests (not in this file) sends its own follow-up that day (`followUpDay` in `CONFIG`). A client with an upload filed since the last request counts as answered (an upload that was not filed does not count); a row marked complete or skipped needs nothing. **No model is used**: the reminder is a fixed text with the client's figures from the request log;
5. sends each reminder to the client's dossier manager for approval (Send Email, "Send and Wait"), one at a time. After the click it goes to the client contact, from the dossier manager;
6. writes one row per upload filed and per reminder queued to its own log (never to the request log), and checks at the end that every upload and every request-log row reached an end status and that every filing and reminder has a log row composed for it. If one did not, it posts an alert. Whether the Drive upload or the log write itself succeeded is not checked: the check reads the rows the flow composed, not the sheet.

## What is in the file

The file is the full flow, built as an example: **every node that would reach a real system is disabled**, and a "dummy" Code node beside it returns invented data or receives what would have been written. The **Manual Trigger** ("Run by hand") runs one morning, 27 Nov 2026, for "Demo Bookkeeping" (the run date is in the example data, so the result does not change with the day you run it):

- 5 uploads: 2 new ones from known clients (filed), one filed the day before (listed again, not filed twice), a `.docx` file (a type the flow does not take: a note to the dossier manager), and one from a sender who is not in the CRM (a note to the office inbox);
- 5 client contacts, with two dossier managers;
- 6 request-log rows: late 8 days (a reminder), late 9 days with its figures unknown (a reminder that says `n/a`), exactly 5 days (no reminder), late 15 days and already reminded (no second one), one answered by an upload, and one complete.

Every name, e-mail address (`example.com`), administration id and amount in the file is invented. The workflow time zone is `Europe/Lisbon`: change it in the workflow settings.

## Import

1. In n8n, open a new workflow, then the **...** menu in the canvas header. The import item there depends on the version:
   - n8n 2.47.7 and 2.49.7: **Import**, then **From file** (pick `workflow.json`) or **From URL** (paste the link of the raw file: the **Raw** button on the file's page on GitHub);
   - n8n 3.4.1: **Import JSON**, then pick `workflow.json`. We found no item for importing from a URL in the 3.4.1 editor's text, so download the raw file first (the **Raw** button on the file's page on GitHub);
   - in any of the three: open the file, copy all of it, and paste it on the empty canvas.

   If a box titled "Importing this from an AI tool?" (after a paste: "Pasting this from an AI tool?") opens, choose **Skip**.
2. Run the workflow from its Manual Trigger (the **Execute workflow** button at the bottom of the editor). Every step runs on the invented data, and nothing leaves n8n. Open a dummy node to see what would have been sent or written.
3. Or from the command line, in this folder: `n8n import:workflow --input=workflow.json`, then `n8n execute --id demoDocumentsFiledAndChased --rawOutput`. `demoDocumentsFiledAndChased` is the file's own `id`, so the import keeps it. `--rawOutput` prints n8n's own log lines (database migrations, the task runner) before the JSON of the run: the JSON starts at the first line that begins with `{`. The exact Docker command of our runs is at the top of [`n8n-run-2026-12-11.txt`](n8n-run-2026-12-11.txt).

The menu, box and button names above are the editor's own English text in n8n 2.47.7, 2.49.7 and 3.4.1, read from each version's Docker image on 11 Dec 2026. The runs in this repository imported the file from the command line, so the clicks themselves were not tried in those runs.

## Accounts and settings for a real run

The real nodes need these accounts. None is in the file: n8n asks for a credential when you enable a node.

| node | account (n8n credential type) | settings to fill in |
|---|---|---|
| Every day 08:00 (Schedule Trigger) | none | enable it and activate the workflow. Set it after the workflow that writes your request log |
| Upload inbox (Google Sheets) | Google Sheets (OAuth2) | `UPLOAD_SHEET_ID` (sheet `Upload inbox`). Your real inbox (a client portal, a mailbox, a form) is your choice; this example reads a table. "Since the last run" is not built |
| CRM contacts (HTTP Request) | your CRM's OAuth2 (generic OAuth2 API) | `CRM_ENDPOINT`. **No CRM was chosen**: its endpoint, auth and answer are placeholders, only the first page of 100 contacts is read, and a failed call has to reach "Sources answered?" as an error (the node's On Error setting, not set in the file) |
| Request log, Own log, Own log rows (Google Sheets) | Google Sheets (OAuth2) | `LOG_SHEET_ID` (sheet `Request log`, read only) and `OWN_LOG_SHEET_ID` (sheet `Filing and reminder log`, matched on `kind`, `administration_id`, `period`, `upload_id`). The write's parameters were not run |
| File in client folder (Google Drive) | Google Drive (OAuth2) | `CLIENT_FOLDER_ID`. Taking the file itself from the inbox and finding or creating the folder per client are not built |
| Stop alert, Alert (Slack) | Slack (API token or OAuth2) | the channel (`#demo-bookkeeping-alerts` in the file) |
| Note to dossier manager, Approve: dossier manager, Mail the client (Send Email) | SMTP | the office sender (`requests@example.com`, in the approval node and in `CONFIG` at the top of the Code nodes) and the office inbox (`office@example.com`, in `CONFIG`). The approval goes to the client's dossier manager and the reminder comes from that dossier manager, both read from the CRM. The approval node uses "Send and Wait"; its parameter names were not run against a mailbox |

To switch a step to real: enable the real node, disable the dummy beside it, and fill in its settings. **For most steps that is not enough.** A real node's answer replaces the item, and the Code node after it reads the shape the dummy returns: the four reads need their answers shaped into what the dummies return, and that is not built. The approval click is: one reminder per click, its answer read at `data.approved`, the reminder taken back by name. A Send and Wait node sends one approval message and hands on one answer, `{ data: { approved, respondedAt } }`, however many items come in, and the items are not in it; so "Loop: one reminder at a time" puts one in per click, the "Approved?" check reads `data.approved`, and the node after it takes the item back by name. The filing rules, the late rule and the reminder text are plain JavaScript in the Code nodes. The office name that signs every reminder, its addresses and the follow-up day (`followUpDay`) are in `CONFIG` at the top of each Code node that holds the flow's code: change them in every one.

A reminder the dossier manager declines goes to "Declined: nothing sent" and is not mailed. With the approval node on, one approve and one decline were run on a copy of this flow in n8n 2.47.7, against a test mail server on a closed network: the approved reminders reached "Mail the client", the declined ones did not. That was not this file, and not a real mailbox.

## Measured figures

All on invented data. The expected answers were written by the person who built the flow; nobody else confirmed them, and nobody confirmed the rules behind them (6 days, counted in calendar days; 5 days left to the request workflow; one reminder per request).

**Right answers on the examples.** There were 28 invented examples (an upload or a request-log row, each with the state around it), split by code into 18 for tuning and 10 held back. The answer per example is one line: filed and where, not filed and why, or late and whether a reminder goes. These runs used the same code as the Code nodes, run in Node.js, not in n8n:

| | tuning set (18, three runs each) | held back (10, one run) |
|---|---|---|
| right | 18 of 18 in every one of 3 runs | 10 of 10 |

The held-back set was run once, after the build, and nothing was changed after it. It is not fully blind: the builder saw its expected answers while building. These examples and their answers are not in this repository.

**This file in n8n.** On 11 Dec 2026 `workflow.json`, as it is in this folder, was imported from the command line (`n8n import:workflow`) and run from its Manual Trigger (`n8n execute`) in n8n 2.47.7, 2.49.7 and 3.4.1: one Docker container per version, with no network, a new user folder and n8n's default settings (diagnostics and version notifications switched off). Each run finished with status success and gave the same item count from every node, the same counts as the 7 Dec run (since then on 11 Dec 2026 only the places of the nodes on the canvas changed, so that no node is drawn on another; no node, connection, setting or name changed):
- 2 uploads filed, 2 notes for uploads not filed;
- 2 reminders through the approval, one per click (the click is simulated), and to the client;
- 4 rows to the flow's own log; no alert.

The record is [`n8n-run-2026-12-11.txt`](n8n-run-2026-12-11.txt). It names the file by its sha256, and a test in `test/flows.test.js` fails when the file here is no longer that file.

[`../../test/flows.test.js`](../../test/flows.test.js) runs this file in a stand-in for n8n (`test/n8n_standin.js`, which is not n8n). It requires the same item count from every node as that n8n run. It also checks that:
- each upload ends filed, not filed, or not known, as listed above, and the one filed the day before is not filed again;
- the `.docx` upload goes to its dossier manager and the unknown sender's to the office inbox, and nothing goes to a sender;
- a reminder goes only to the two clients late 6 days or more who were not reminded since the last request, each from its own dossier manager, after the click; the reminder for €1,530.00 over 3 bank lines says so, and the one with unknown figures says `n/a`, never 0;
- the counts do not change with the day it runs.

## What was not checked

- No upload inbox, CRM, Google Sheet, Drive folder, mailbox or Slack workspace was reached. The parameter names of the Google Sheets, Google Drive and Send and Wait nodes were not read from the installed nodes.
- In this file the approval click is simulated, and approves every reminder as composed; a decline did not run in this file. **The edit form of the approval node is not built.** No mail reached a client.
- **The stop branch and the end-of-run alert did not run in n8n**: in the example every source answers and every row reaches an end status. They were checked only outside n8n, by tests that are not in this repository.
- **The file was imported from the command line, not through the editor.** The editor's import menu item, a paste on the canvas and the **Execute workflow** button were not clicked.
- In n8n 3 only version 3.4.1 was tried, and only this example run, in which every node that reaches a real system is disabled. No such node ran in any n8n version.
- The request log is written by another workflow, which is not in this file. This flow reads it as it is and never writes it; the shape it expects is the one in the example data.

## What the rules do not catch

- **A wrong request log.** The reminder takes its client, period, line count and total from the request log as they are. A wrong figure there goes into the reminder.
- **An upload that is the wrong document.** Filing goes by sender and file type. A file from a known client is filed in that client's folder whatever it holds; nobody opens it.
- **A reminder with unknown figures.** When the request log has no line count or total, the reminder says `n/a` for both. It still goes to the dossier manager for approval, who can hold it.
- **The approval mail does not show the client's address.** The dossier manager reads the reminder's text. The address it will go to (the contact's e-mail in your CRM) is not in that text or in the subject, so a wrong address in the CRM is not seen at the click.
- **A note for an upload that is not filed is sent again on every run.** The flow's own log has a row per upload filed and per reminder queued, and none per note. While the upload inbox still lists an upload that was not filed, each run sends its note again (to the dossier manager, or to the office inbox for a sender who is not in the CRM).
