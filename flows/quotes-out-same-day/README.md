# Quotes out the same day (n8n example flow, invented data)

File to import: [`workflow.json`](workflow.json). The tests: [`../../test/flows.test.js`](../../test/flows.test.js).

## What it does

A small trade business gets quote requests through its website form. Every 15 minutes the flow:

1. reads four sources: the new requests from the form store, the price list (a Google Sheet you edit), its own quote log (a Google Sheet, one row per quote), and the replies on the threads of quotes already sent (Gmail). If the form store, the price list or the quote log does not answer, or the price list is empty, the run stops and posts an alert (Slack): no quote is sent and nothing is logged. A failed read of the replies is not checked: the run goes on, but drafts no follow-up and writes no reply to the log that run;
2. prices each request from the price list, in code: an item matches a row by its code or its description (trimmed, case ignored), nothing else. Per line: quantity times unit price, VAT per line, each rounded to the cent; the total is the sum of the lines plus the sum of their VAT. **No model is used**: the quote is a lookup and arithmetic, and the mail is a fixed text;
3. marks a request it cannot price as "not known" and names what is missing: an item with no row in the price list, a quantity that is not above zero, or photos with no items. No price is guessed. Photos are passed on as links and never opened;
4. writes a reply on a sent quote to the quote log as `replied`, and drafts a follow-up for a sent quote with no reply from day 3 after sending, once;
5. composes each mail and checks it in code before anyone sees it: the opening sentence with seven plain-code checks (every figure from the quote's rows, the customer named and no other, one English sentence of 12 to 40 words, the word "quote", no judgement or reason words), and the whole mail with an arithmetic check (the Total is the sum of the lines to the cent, each unit price and VAT rate is the price list's, every amount in the mail is one of the quote's amounts, and the one amount in the opening sentence is the total);
6. sends each quote and follow-up that passed to the owner for approval, one per click (Send Email, "Send and Wait", approve and decline buttons). Nothing goes to a customer without that click, and a declined one is not sent. After the click the mail is checked again, then sent to the customer;
7. sends a "not known" request, or a draft that failed its checks, to the owner only, as a list of what is missing or failed (with "Blocked, not sent" in the subject for a failed draft). That node's To address is the owner's, written in the node, not read from the item;
8. writes one row per quote to the quote log, and books one calendar event (Google Calendar) for each accepted quote that has a job date. The new event's id goes back on the quote's log row, and a row with an event id is not booked again.

The owner sets "accepted" and the job date on the quote log by hand.

## What is in the file

The file is the full flow, built as an example: **every node that would reach a real system is disabled**, and a "dummy" Code node beside it returns invented data or receives what would have been written. The **Manual Trigger** ("Run by hand") runs one round for "Demo Tiling & Repairs" on 4 Dec 2026 (the run date is in the example data, so the result does not change with the day you run it):

- 5 new requests: 2 priced, 1 with an item not in the price list, 1 with photos and no items, 1 with a quantity of zero;
- 7 rows in the quote log: a quote sent 3 days before (it gets its follow-up), one sent 2 days before (not yet), one with a reply (written back as `replied`), one that already had its follow-up, one accepted with a job date (booked), one already booked, one accepted with no job date (it waits for the owner);
- 2 replies, one of them on a quote that is not in the log.

Every name, e-mail address (`example.com`, `example.org`, `example.net`), street address, price and photo link in the file is invented. The VAT rates (23 % and 6 %) are only examples. The workflow time zone is `Europe/Lisbon`: change it in the workflow settings.

## Import

1. In n8n, open a new workflow, then the **...** menu in the canvas header. The import item there depends on the version:
   - n8n 2.47.7 and 2.49.7: **Import**, then **From file** (pick `workflow.json`) or **From URL** (paste the link of the raw file: the **Raw** button on the file's page on GitHub);
   - n8n 3.4.1: **Import JSON**, then pick `workflow.json`. We found no item for importing from a URL in the 3.4.1 editor's text, so download the raw file first (the **Raw** button on the file's page on GitHub);
   - in any of the three: open the file, copy all of it, and paste it on the empty canvas.

   If a box titled "Importing this from an AI tool?" (after a paste: "Pasting this from an AI tool?") opens, choose **Skip**.
2. Run the workflow from its Manual Trigger (the **Execute workflow** button at the bottom of the editor). Every step runs on the invented data, and nothing leaves n8n. Open a dummy node to see what would have been sent or written.
3. Or from the command line, in this folder: `n8n import:workflow --input=workflow.json`, then `n8n execute --id demoQuotesOutSameDay --rawOutput`. `demoQuotesOutSameDay` is the file's own `id`, so the import keeps it. `--rawOutput` prints n8n's own log lines (database migrations, the task runner) before the JSON of the run: the JSON starts at the first line that begins with `{`. The exact Docker command of our runs is at the top of [`n8n-run-2026-12-11.txt`](n8n-run-2026-12-11.txt).

The menu, box and button names above are the editor's own English text in n8n 2.47.7, 2.49.7 and 3.4.1, read from each version's Docker image on 11 Dec 2026. The runs in this repository imported the file from the command line, so the clicks themselves were not tried in those runs.

## Accounts and settings for a real run

The real nodes need these accounts. None is in the file: n8n asks for a credential when you enable a node.

| node | account (n8n credential type) | settings to fill in |
|---|---|---|
| Every 15 minutes (Schedule Trigger) | none | enable it and activate the workflow. Limiting it to opening hours is not built |
| Form store: new requests (HTTP Request) | your form store's API key (Header Auth) | `FORM_STORE_ENDPOINT`. **No form store was chosen**: its endpoint, auth and answer are placeholders, and a failed call has to reach "Sources answered?" as an error (the node's On Error setting, not set in the file) |
| Price list, Quote log, and the two quote log writes (Google Sheets) | Google Sheets (OAuth2) | `PRICE_LIST_SHEET_ID` (sheet `Price list`, columns `code`, `description`, `unit`, `unit_price` excluding VAT, `vat_rate` in percent) and `QUOTE_LOG_SHEET_ID` (sheet `Quote log`, matched on `quote_id`). Shaping the rows the node reads into the shape the dummies return is not built |
| Replies on sent quotes (Gmail) | Gmail (OAuth2) | the search reads the inbox of the last 7 days (at most 100 mails) for subjects with "Your quote Q-". Reading the quote number from the subject is not built: the dummy returns it already matched |
| Stop alert (Slack) | Slack (API token or OAuth2) | the channel (`#demo-quotes-alerts` in the file). A Send Email node could carry the same text instead; not tried |
| The owner approves, Mail the customer, Owner gets the list (Send Email) | SMTP | the sender (`quotes@demo-tiling.example.com`) and the owner's address (`owner@demo-tiling.example.com`), in the approval node and in "Owner gets the list". The approval node uses "Send and Wait"; its parameter names were not run against a mailbox |
| Book the job (Google Calendar) | Google Calendar (OAuth2) | `CALENDAR_ID`. One all-day event per job date |

To switch a step to real: enable the real node, disable the dummy beside it, and fill in its settings. **For most steps that is not enough.** A real node's answer replaces the item, and the Code node after it reads the shape the dummy returns: the four reads need their answers shaped into what the dummies return, and the quote log write after the mail needs the quote, not the mail server's answer. None of that is built. The approval click is: one mail per click, its answer read at `data.approved`, the quote taken back by name. A Send and Wait node sends one approval message and hands on one answer, `{ data: { approved, respondedAt } }`, however many items come in, and the items are not in it; so "Loop: one quote at a time" puts one in per click, the "Approved?" check reads `data.approved`, and the node after it takes the item back by name. With the approval node on, one approve and one decline were run on a copy of this flow in n8n 2.47.7, against a test mail server on a closed network: on the approve the 3 mails went to the customers, on the decline none did. That was not this file, and not a real mailbox. The pricing, the checks and the mail text are plain JavaScript in the Code nodes. The business name that signs every mail (`office`), the owner's address (`owner`) and the follow-up day (`followupAfterDays`) are in `CONFIG` at the top of each Code node that holds the flow's code: change them in every one.

## Measured figures

All on invented data. The expected answers were written by the person who built the flow; nobody else confirmed them, and nobody confirmed the rules behind them (matching by code or description, rounding per line, the 3 days counted in calendar days).

**Right answers on the example requests.** There were 24 invented examples (new requests, and quote log rows with their replies), split by code into 16 for tuning and 8 held back. The answer per example is one line: the status, the total including VAT, the follow-up, and the calendar event. These runs used the same code as the Code nodes, run in Node.js, not in n8n:

| | tuning set (16, three runs each) | held back (8, one run) |
|---|---|---|
| first complete build | 16 of 16 right in every one of 3 runs | 8 of 8 right |
| after the three fixes below | 16 of 16 right in every one of 3 runs | 8 of 8 right |

**The sentence checks.** 18 invented sentences were run through the seven checks: 5 good ones pass (three quote sentences, two follow-ups), and 13 faulty ones fail on the check they were written to fail. They contained a total that is not the sum of the lines, a price not in the list, a discount, another customer, no customer name, two sentences, no "quote", a judgement, a reason, Portuguese, and follow-ups with the wrong sent date, the wrong total and "unfortunately". These sentences and the 24 expected answers are not in this repository.

**Three faults, fixed before this file was published.** A review of the flow before publishing found three faults, each now covered by a test outside this repository that failed before the fix and passes after it:
- a draft that failed its checks was still addressed to the customer, and "Owner gets the list" sent to the address in the item. Now a failed draft is addressed to the owner, and that node's To address is the owner's, written in the node;
- a reply was only seen while it was within the 7-day mail read, and no step wrote it to the quote log, so a later run could draft a follow-up to a customer who had replied. Now the node **Replies to the log** writes `replied` on the quote's row the first time a reply is read;
- the arithmetic check let the net amount through as the total when the Total line was right. Now the opening sentence may name one amount, the total.

**This file in n8n.** On 11 Dec 2026 `workflow.json`, as it is in this folder, was imported from the command line (`n8n import:workflow`) and run from its Manual Trigger (`n8n execute`) in n8n 2.47.7, 2.49.7 and 3.4.1: one Docker container per version, with no network, a new user folder and n8n's default settings (diagnostics and version notifications switched off). Each run finished with status success and gave the same item count from every node, the same counts as the 7 Dec run (since then on 11 Dec 2026 only the places of the nodes on the canvas changed, so that no node is drawn on another; no node, connection, setting or name changed):
- 5 requests priced into 2 quotes and 3 "not known", and 1 follow-up due;
- 6 mails composed. The 2 quotes and the follow-up passed their checks and went to the owner for approval, one per click (the click is simulated), then to the 3 customers. The 3 "not known" lists, which carry no price to check, went to the owner only;
- 1 reply written to the log as `replied`; 7 quote log rows; 1 calendar event, and its id on the log.

The record is [`n8n-run-2026-12-11.txt`](n8n-run-2026-12-11.txt). It names the file by its sha256, and a test in `test/flows.test.js` fails when the file here is no longer that file.

[`../../test/flows.test.js`](../../test/flows.test.js) runs this file in a stand-in for n8n (`test/n8n_standin.js`, which is not n8n). It requires the same item count from every node as that n8n run. It also checks that:
- the 3 requests that cannot be priced go to the owner only, and the "Owner gets the list" node's address is fixed in the node;
- a mail goes to a customer only after the click;
- the quote for €630.00 net comes to €756.20 with €126.20 VAT, and its opening sentence gives €756.20;
- the reply on a sent quote is written to the log as `replied`, and that quote gets no follow-up;
- the counts do not change with the day it runs.

## What was not checked

- No form store, Google Sheet, mailbox, Slack workspace or calendar was reached. The parameter names of the Google Sheets, Gmail, Google Calendar and Send and Wait nodes were not read from the installed nodes.
- In this file the approval click is simulated, and approves every mail as composed; a decline did not run in this file. **The edit form of the approval node is not built.** The check after the click is there for an edited mail; no edit was made. No mail reached a customer.
- **A draft that fails its checks does not occur in this example run.** Its route to the owner was checked only by a test outside n8n that is not in this repository.
- **A failed read of the replies stops nothing**: the source check covers the form store, the price list and the quote log only. A failed read drafts no follow-up and writes no reply that run; the next run that reads the replies catches up, within the 7 days the read covers.
- **The stop branch did not run in n8n**: in the example every source answers. The empty price list and a failed source were checked only outside n8n, by tests that are not in this repository.
- **The file was imported from the command line, not through the editor.** The editor's import menu item, a paste on the canvas and the **Execute workflow** button were not clicked.
- In n8n 3 only version 3.4.1 was tried, and only this example run, in which every node that reaches a real system is disabled. No such node ran in any n8n version.
- Matching a reply to its quote by the quote number in the subject is not built (see above). A reply that came and was older than 7 days before any run read it is never seen.
- **A calendar or sheet call that fails halfway can book a job twice.** When the calendar creates an event and the quote log update after it fails (or the calendar fails on the next event), that event id is never written, and the next run books the job again. Booking one item at a time, or the owner checking the calendar after a failed run, closes it; not built. The event is paired with its quote by item order, which was not tried against a calendar.

## What the checks do not catch

The checks are word lists, patterns and arithmetic. They stop the faults they were written for and nothing else, and the owner's click is the stop for everything below. The first two lines were tried on the same code as the Code nodes, run in Node.js, not in n8n.

- **The words around the right figure.** "comes to €756.20 excluding VAT", for a quote whose total including VAT is €756.20, passes the seven checks and the arithmetic check: the checks hold the figure, not the words next to it.
- **A promise in words in a follow-up.** "we sent you quote Q-3050 for €468.27 on 2026-12-01, and the tiles arrive next Tuesday morning" passes all checks: the follow-up is held to the quote's number, total and sent date, and no check reads meaning.
- **A price list that is wrong.** The checks compare the mail with the price list, so a wrong price in the list goes into the quote with every check passing.
- **Markup in the customer's name.** The name typed into the website form goes into the mail text as typed, and the approval node's message is that mail text (`{{ $json.mail.body }}`): no node in this file turns HTML into plain characters, and no check stops it. A name that holds HTML can show as markup in the approval mail. Read the name as text from a stranger.
- **The approval mail does not show the customer's address.** Its subject is `Approve:` and the mail's subject, and its text is the mail's text. The address the quote will go to (`mail.to`, from the form) is in neither, so the owner approves without seeing where the mail goes.
