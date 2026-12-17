# Orders in, without retyping (n8n example flow, invented data)

File to import: [`workflow.json`](workflow.json). The tests: [`../../test/flows.test.js`](../../test/flows.test.js).

## What it does

A supplier gets orders by e-mail, written any way the customer likes. For each order e-mail the flow:

1. takes card, bank and ID numbers out of the text by code, in the forms the code knows (a card number written in groups or with a valid check digit, an IBAN of one of 15 countries, an ID number that has a label, a UK National Insurance number), before the model step sees it. Three later Code nodes read the e-mail as it came in, to check against it; none of their outputs holds the number (a test checks this). Attachments are not read;
2. asks a model (Claude, one call) to **copy** the customer, each product with its quantity, and the requested delivery date, each with a QUOTE: the words of the e-mail it copied them from. The model writes text only. It is told never to work anything out;
3. checks every quote against the e-mail as the model was shown it, in code. A field that does not stand inside its quote is dropped and counts as missing;
4. turns quantities into whole numbers and the date into `yyyy-mm-dd` by code, counting from the e-mail's own date (so "Monday 7 December" and "04/12/2026" become dates; "next week" does not). An order with no customer, no products or no date is "not known", with the missing fields named. An e-mail with two orders gives two;
5. builds one review line per order from the checked fields, and checks it with seven plain-code checks, among them: every figure also in the e-mail, the customer named, one English sentence of 12 to 40 words, no judgement or reason words;
6. flags an e-mail that holds one of four words, `damaged`, `refund`, `complaint` or `cancel`, as a whole word ("Read this one first");
7. sends the review line (or, when it failed its checks or the order is not known, the fields as read) and the e-mail to the sales owner for approval (Slack, "Send and Wait"). After the click, one row per order goes to a review table (Google Sheets). It is not your order system: a person moves the rows on.

## What is in the file

The file is the full flow, built as an example: **every node that would reach a real system is disabled**, and a "dummy" Code node beside it returns invented data or receives what would have been written. **The model is not called**: the dummy beside the model step returns answers written by hand, one per example e-mail. The **Manual Trigger** ("Run by hand") runs 6 invented order e-mails to "Demo Coffee Supply":

- a plain order, with the date written `04/12/2026`;
- one with words for numbers ("a dozen", "twenty") and a weekday in the date ("Monday 7 December");
- one e-mail with two orders, for two shops;
- one with no date ("Delivery next week": "not known", missing the requested date);
- one that opens with a complaint about a damaged delivery (flagged "Read this one first");
- one with an IBAN in the signature (taken out before the model step).

The review-table dummy holds the 7 rows the flow is expected to write; it ignores the items it receives. A test checks that the rows the flow builds are exactly these.

That is 7 orders from 6 e-mails. Every business, person and e-mail address (all on `example.com`) is invented. The IBAN is the standard example IBAN of the IBAN registry, with a valid check digit so that the number removal has something to take out. The workflow time zone is `Europe/Lisbon`: change it in the workflow settings.

## Import

1. In n8n, open a new workflow, then the **...** menu in the canvas header. The import item there depends on the version:
   - n8n 2.47.7 and 2.49.7: **Import**, then **From file** (pick `workflow.json`) or **From URL** (paste the link of the raw file: the **Raw** button on the file's page on GitHub);
   - n8n 3.4.1: **Import JSON**, then pick `workflow.json`. We found no item for importing from a URL in the 3.4.1 editor's text, so download the raw file first (the **Raw** button on the file's page on GitHub);
   - in any of the three: open the file, copy all of it, and paste it on the empty canvas.

   If a box titled "Importing this from an AI tool?" (after a paste: "Pasting this from an AI tool?") opens, choose **Skip**.
2. Run the workflow from its Manual Trigger (the **Execute workflow** button at the bottom of the editor). Every step runs on the invented data, and nothing leaves n8n. Open a dummy node to see what would have been sent or written.
3. Or from the command line, in this folder: `n8n import:workflow --input=workflow.json`, then `n8n execute --id demoOrdersEmailRead --rawOutput`. `demoOrdersEmailRead` is the file's own `id`, so the import keeps it. `--rawOutput` prints n8n's own log lines (database migrations, the task runner) before the JSON of the run: the JSON starts at the first line that begins with `{`. The exact Docker command of our runs is at the top of [`n8n-run-2026-12-11.txt`](n8n-run-2026-12-11.txt).

The menu, box and button names above are the editor's own English text in n8n 2.47.7, 2.49.7 and 3.4.1, read from each version's Docker image on 11 Dec 2026. The runs in this repository imported the file from the command line, so the clicks themselves were not tried in those runs.

## Accounts and settings for a real run

The real nodes need these accounts. None is in the file: n8n asks for a credential when you enable a node.

| node | account (n8n credential type) | settings to fill in |
|---|---|---|
| Order email arrives (read_email, real) (Webhook) | none | the path (`demo-coffee-supply-orders` in the file). Point your orders mailbox's forward at the production URL and activate the workflow. Turning the forwarded mail into the shape the next node reads (`body.ticket` with `from`, `date`, `subject` and `body`) is not built |
| Claude copies the fields (Basic LLM Chain) and Claude Haiku 5.5 (Anthropic Chat Model) | Anthropic (API key) | enable both and disable the dummy beside them. The model is `claude-haiku-5-5`, thinking off, at most 800 output tokens. These two nodes were on in the runs with the model below, but in a copy of the flow, not this file. The prompt names "Demo Coffee Supply": put your own business in it |
| Sales owner approves (Slack) | Slack (API token or OAuth2) | the channel (`#orders-review` in the file). Its parameter names were not read from the installed node and it was not run |
| Review table: add rows (Google Sheets) | Google Sheets (OAuth2) | `REVIEW_SPREADSHEET_ID` (sheet `review`, columns `case_id`, `customer`, `items`, `requested_date`, `missing`, `person_first`, `approved_by`). Its parameter names were not read from the installed node and it was not run |

To switch a step to real: enable the real node, disable the dummy beside it, and fill in its settings. For the approval the pairing is built: the Slack node's answer replaces the item, so "Loop: one email at a time" puts one e-mail in per click, the "Approved?" check reads the answer's `data.approved`, and the rows are taken back by name; a declined e-mail gets no row. That answer shape was recorded on the mail version of Send and Wait, not on Slack, and the Slack node was not run. The edit form is not built: the sales owner approves or declines, and corrects a field in the review table. The same goes for the e-mail itself: **Fixed forms**, **Check the review line** and **Complaint words** read it from the node "Read fixture: order emails (read_email, dummy)" by name, so with the webhook on, that node has to stay in the chain, disabled, so that it passes the webhook's item on, or the three have to read the e-mail from **Numbers out of the text** instead (not built). The checks, the date and quantity rules and the review line are plain JavaScript in the Code nodes.

## Measured figures

All on invented data. The expected answers were written by the person who built the flow; nobody else confirmed them.

**Right answers on the examples, with the model called.** There were 27 invented order e-mails, split by code into 18 for tuning and 9 held back. The answer per e-mail is one line built by code from the checked fields: customer, items, requested date, or "not known" with what is missing. On 29 Nov 2026 they ran through a copy of this flow with the model step switched on (Claude Haiku 5.5, real calls), in n8n 2.47.7 in a throwaway Docker container:

| | tuning set (18, three runs each) | held back (9, one run) |
|---|---|---|
| first complete build | 15 of 18 right in all 3 runs | 9 of 9 right |
| final build | 17 of 18 right in all 3 runs; the 18th wrong in 2 of the 3 | 9 of 9 right |

Between the two, the cap on the model's answer went from 400 to 800 output tokens: both two-order e-mails in the tuning set had been cut off at 400. The one tuning miss left is an e-mail that opens with a refund question: in 2 of 3 runs Claude wrote the customer as "none", and the flow answered "not known: customer" instead of the name. The held-back set ran twice, once after each build, and nothing was changed to fit it. A complaint word was flagged right in all 27. The copy that ran was built from the flow of that day; it is not this file byte for byte. These e-mails and their answers are not in this repository. 27 e-mails are an example, not a rate on real mail.

**This file in n8n.** On 11 Dec 2026 `workflow.json`, as it is in this folder, was imported from the command line (`n8n import:workflow`) and run from its Manual Trigger (`n8n execute`) in n8n 2.47.7, 2.49.7 and 3.4.1: one Docker container per version, with no network, a new user folder and n8n's default settings (diagnostics and version notifications switched off). The model was not called (its node is disabled; the dummy answers). Each run finished with status success and gave the same item count from every node that gave items: 6 e-mails in, 6 through every check and the simulated click, one per click, and 7 review rows out, the same counts as the 7 and 10 Dec runs (after 7 Dec the number-removal step pasted into the flow changed: a Belgian VAT number after its label is removed, and the card search restarts after a run of digits that is not a card; re-run on 10 Dec after the step also removes a card written as one unbroken run of digits right after a trip number; on 11 Dec 2026 only the places of the nodes on the canvas changed, so that no node is drawn on another; no node, connection, setting or name changed).

The record is [`n8n-run-2026-12-11.txt`](n8n-run-2026-12-11.txt). It names the file by its sha256, and a test in `test/flows.test.js` fails when the file here is no longer that file.

[`../../test/flows.test.js`](../../test/flows.test.js) runs this file in a stand-in for n8n (`test/n8n_standin.js`, which is not n8n). It requires the same item count from every node as that n8n run. It also checks that:
- the IBAN is taken out before the model step and is in no later node's output;
- the 7 review rows the flow builds are the 7 the review-table dummy holds: customer, items, date, the missing date of the "next week" e-mail, and the complaint flag;
- every row went through the simulated click before the review table;
- the counts do not change with the day it runs.

## What was not checked

- No mailbox, Slack workspace or Google Sheet was reached. The Slack and Google Sheets parameter names were not read from the installed nodes.
- **In the run of this file, the model was not called.** The model's answers in it were written by hand. The runs with the model are the ones above, on a copy of the flow.
- The approval click is simulated, and approves every order as read; a decline did not run in n8n. **The edit form is not built.** The Slack approval was not run with a real answer.
- **The file was imported from the command line, not through the editor.** The editor's import menu item, a paste on the canvas and the **Execute workflow** button were not clicked.
- In n8n 3 only version 3.4.1 was tried, and only this example run. No node that reaches a real system ran in any n8n version.

## What the checks do not catch

The checks hold the model to the words of the e-mail. They stop a field the e-mail does not contain, and nothing else; the sales owner's click is the stop for the rest.

- **A right quote, read the wrong way.** A date written `04/12/2026` is read day first (4 December). A customer who writes month first gets the wrong date, with every check passing.
- **The weekday.** "Tuesday 27 November" is read as 27 November; the weekday is not checked against the date.
- **The wrong words from the right e-mail.** When an e-mail names two shops, the model can copy the other one, and the quote stands in the e-mail.
- **The flag words in another form.** "damage", "cancellation", "cancelled", "complaints" and "refunds" are not flagged: the four words are matched whole.
- **A figure from elsewhere in the e-mail.** The numbers check allows any figure that is in the e-mail, so a quantity copied from the wrong line passes it.
- **Two orders, one not known.** An e-mail with two orders where one is "not known" gives the answer "not known" with the missing fields of both; the review table still gets one row per order.
- **Markup in the e-mail reaches the approval message as typed.** The approval text ends with the e-mail's text (after the numbers are taken out), and the approval node's message is that text (`{{ $json.message }}`): no node in this file turns markup into plain characters. A Slack mention or a link label written in the e-mail can show in the approval message as a real one. Read that message as text from a stranger.
