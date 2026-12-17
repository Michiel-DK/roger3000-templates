# No lead left waiting (n8n example flow, invented data)

File to import: [`workflow.json`](workflow.json). The tests: [`../../test/flows.test.js`](../../test/flows.test.js).

## What it does

An enquiry arrives from your website form. The flow then:

1. finds the contact in your CRM by e-mail address (trimmed, lower case), or creates it. It writes each contact once and updates it after that;
2. picks the owner and the tag from a routing table you edit (a Google Sheet: which person handles which kind of enquiry);
3. takes card, bank and ID numbers out of the message, by code, in the forms the code knows (see "What the checks do not catch"), before the model or the owner sees it (the routing step before it reads the raw message only to look for the person-first words);
4. drafts a one-sentence reply with one model call (Anthropic). The model writes text only. It gets the enquirer's first name, the owner's name, the topic and the message after step 3. It also gets, as words the reply must not use, the names of the other owners in the routing table and the other topics. It never gets the phone or e-mail field;
5. checks the draft with seven plain-code checks. Each is a word list or a pattern, not a reading of the sentence: numbers (no figure that is not in the enquiry), person (the owner's full name is there and no other owner's full name; the enquirer's first name is there), topic (the topic word is there and no other topic's exact name), length (one sentence of 12 to 40 words), language (enough common English words, and none of the ad-platform words on the checker's jargon list, such as "campaign"), reasons (none of 14 reason words, such as "because" and "due to") and judgement (none of 26 judgement words, such as "good" and "bad"). In the node's own output person is called "actor" and topic "field", and a missing enquirer name reads "campaign Joana not named". A draft that fails is drafted once more; after a second failure the owner gets the enquiry with an empty reply box;
6. asks the owner to approve or decline the reply (Slack "Send and Wait", with approve and decline buttons). The request is also the owner's new-lead alert. Nothing goes to the enquirer without that click;
7. after the click, sends the reply by e-mail and logs it as an activity on the CRM contact, with the time of the first reply.

No enquiry is dropped:
- With no usable e-mail address, nothing is written to the CRM. The enquiry goes to a "needs a look" channel.
- A topic with no row in the routing table also goes to "needs a look", and the contact is still written.
- An enquiry with no first name gets no draft either (the check needs the enquirer named): it goes to its owner with an empty reply box.
- A message with a person-first word (complaint, damaged, lawyer, solicitor, unhappy) gets no draft: the owner reads it first and answers outside this flow (the flow has no step for that answer, so `first_reply_at` stays empty for that lead).

## What is in the file

The file is the full flow, built as an example: **every node that would reach a real system is disabled**, and a "dummy" Code node beside it returns invented data or receives what would have been written. The **Manual Trigger** ("Run by hand") runs 24 invented enquiries for "Demo Kitchens" through every step. The model step is disabled too: its dummy returns a reply written in advance for each example enquiry, so the example run calls no model and needs no account.

Every name, e-mail address (`example.com`, `example.org`, `example.net`) and phone number in the file is invented. The card and bank numbers are standard test numbers. The phone numbers start `+351 000`, which no Portuguese number does, so none can reach anyone. The workflow time zone is `Europe/Lisbon`: change it in the workflow settings.

## Import

1. In n8n, open a new workflow, then the **...** menu in the canvas header. The import item there depends on the version:
   - n8n 2.47.7 and 2.49.7: **Import**, then **From file** (pick `workflow.json`) or **From URL** (paste the link of the raw file: the **Raw** button on the file's page on GitHub);
   - n8n 3.4.1: **Import JSON**, then pick `workflow.json`. We found no item for importing from a URL in the 3.4.1 editor's text, so download the raw file first (the **Raw** button on the file's page on GitHub);
   - in any of the three: open the file, copy all of it, and paste it on the empty canvas.

   If a box titled "Importing this from an AI tool?" (after a paste: "Pasting this from an AI tool?") opens, choose **Skip**.
2. Run the workflow from its Manual Trigger (the **Execute workflow** button at the bottom of the editor). Every step runs on the invented data, and nothing leaves n8n. Open a dummy node to see what would have been sent or written.
3. Or from the command line, in this folder: `n8n import:workflow --input=workflow.json`, then `n8n execute --id demoNoLeadLeftWaiting --rawOutput`. `demoNoLeadLeftWaiting` is the file's own `id`, so the import keeps it. `--rawOutput` prints n8n's own log lines (database migrations, the task runner) before the JSON of the run: the JSON starts at the first line that begins with `{`. The exact Docker command of our runs is at the top of [`n8n-run-2026-12-11.txt`](n8n-run-2026-12-11.txt).

The menu, box and button names above are the editor's own English text in n8n 2.47.7, 2.49.7 and 3.4.1, read from each version's Docker image on 11 Dec 2026. The runs in this repository imported the file from the command line, so the clicks themselves were not tried in those runs.

## Accounts and settings for a real run

The real nodes need these accounts. None is in the file: n8n asks for a credential when you enable a node.

| node | account (n8n credential type) | settings to fill in |
|---|---|---|
| Enquiry arrives (webhook) | none | the path `demo-kitchens-enquiry`; point your form, or a forwarded enquiry mail, at the production URL. Fields read: `name`, `email`, `phone`, `topic`, `message`, `received_at` (optional); any other field is dropped. **Disable the dummy "Read fixture: enquiries" after it as well:** that dummy ignores what the webhook receives and returns the 24 invented enquiries. The note on the webhook node in the file does not say this |
| CRM: find contact, upsert contact, log activity (HTTP Request) | your CRM's API key (Header Auth) | `CRM_HOST` and the three endpoints. **No CRM was chosen**: shaping its answer into `{ contacts: [...] }` is not built. For a contact that already exists, the upsert sets `created_at` to this enquiry's time and empties `first_reply_at`, so the waiting clock starts again with each enquiry; on a real CRM that overwrites the contact's first creation date unless you map it to another field |
| Routing table (Google Sheets) | Google Sheets (OAuth2) | `ROUTING_SPREADSHEET_ID`, sheet `routing`, columns `topic`, `owner`, `tag`, `slack`. Shaping the rows into `{ routing: [...] }` is not built |
| Draft (Anthropic) | an Anthropic API key | `MODEL_ID`. Mapping the model's answer to the `text` field is not built |
| The owner approves the reply (Slack, Send and Wait) | Slack (API token or OAuth2) | the channel comes from the `slack` column of the routing table (`#needs-a-look` when there is no owner). The example table holds user handles (`@ana-demo`) while the node is set to send to a channel; whether Slack accepts that was not tried. The node's answer replaces the item, so the click has to be merged back with the enquiry: not built (see below) |
| Send the reply (Send Email) | SMTP | the sender address (`enquiries@demo-kitchens.example.com` in the file) |

To switch a step to real: enable the real node, disable the dummy beside it, and fill in its settings. **For the model step and the approval step that is not enough.** A real node's answer replaces the item, and the Code node after it reads the enquiry from that item: **Check the reply** needs the enquiry and its facts beside the model's text, and **Mail and activity records** needs the enquiry beside the click. Merging the answer back with the enquiry (for example with `$('node name').item`) is not built, so with only the Anthropic node or only the Slack node enabled the next Code node stops with an error. The mail node has the same effect, and the CRM activity node already reads from **Mail and activity records** for that reason. The person-first words, the prompt and the checks are plain JavaScript in the Code nodes.

The alert for a lead nobody answered is a separate workflow and is not in this file. This flow writes `created_at` on the contact and sets `first_reply_at` when the reply is approved, so an unanswered lead keeps an empty `first_reply_at`. The [response-time alert](../../n8n/response-time-alert.md) template in this repository does that job, but it reads its own sheet columns (`received_at`, `replied_at`). The two were never run together.

## Measured figures

All on invented data. The expected answers were written by the person who built the flow; nobody else confirmed them.

**Right answers on the example enquiries.** There were 24 invented enquiries, split by code into 15 for tuning and 9 held back. The answer per enquiry is one line: the owner, the tag, new or existing contact, and reply drafted or not. These runs used a copy of the flow in a throwaway n8n 2.47.7, with the replies written in advance in place of the model:

| | tuning set (15, three runs each) | held back (9, one run) |
|---|---|---|
| first complete build | 14 of 15 right in every one of 3 runs | 9 of 9 right |
| final | 15 of 15 right in every one of 3 runs | 9 of 9 right |

The one tuning miss of the first build was a message asking for a refund. "refund" was on the person-first list, so that enquiry got no draft, though the expected answer said it should. "refund" was taken off the list. So a message whose only risky word is "refund" now gets a draft, which the owner still reads before it goes. No held-back enquiry was used to change the flow.

**The reply checks.** 18 invented reply drafts were run through the seven checks: 6 good ones pass, and 12 faulty ones fail on the check they were written to fail. They contained a price, a discount, a date, a time, another person of the team, two people, no enquirer name, a judgement, two sentences, a reason, another kind of enquiry, and Portuguese. These drafts and the 24 expected answers are not in this repository.

**The run in n8n.** This workflow ran in n8n 2.47.7 on 27 Nov 2026 (Docker, no network, Manual Trigger), before most of the comments in its Code nodes were taken out for this repository and before the checker code in **Check the reply** was last changed. It finished with status success:
- 24 enquiries in and 22 CRM writes (the 2 without an e-mail address skip it);
- 17 replies drafted. 2 failed the checks, were drafted once more, and passed;
- 7 with no draft: 3 complaints, 2 without an e-mail address, 2 with no routing row;
- 24 approval requests (the click is simulated): 20 to an owner and 4 to the needs-a-look channel (the 2 without an e-mail address and the 2 with no routing row). 17 of the 24 carry a reply; then 17 mails and 17 activities.

**This file in n8n.** On 11 Dec 2026 `workflow.json`, as it is in this folder, was imported from the command line (`n8n import:workflow`) and run from its Manual Trigger (`n8n execute`) in n8n 2.47.7, 2.49.7 and 3.4.1: one Docker container per version, with no network, a new user folder and n8n's default settings (diagnostics and version notifications switched off). Each run finished with status success and gave the same item count from every node that gave items as the 27 Nov, 1 Dec and 10 Dec runs. The record is [`n8n-run-2026-12-11.txt`](n8n-run-2026-12-11.txt). (Since 1 Dec only the number-removal step pasted into the flow changed: a Belgian VAT number after its label is removed, and the card search restarts after a run of digits that is not a card; re-run on 10 Dec after the step also removes a card written as one unbroken run of digits right after a trip number. The file did not change after 10 Dec; it was run again on 11 Dec so that its record carries the current wording of the record header.) It names the file by its sha256, and a test in `test/flows.test.js` fails when the file here is no longer that file.

[`../../test/flows.test.js`](../../test/flows.test.js) runs this file in a stand-in for n8n (`test/n8n_standin.js`, which is not n8n). It requires the same item count from every node as that n8n run. It also checks that:
- no card or bank number from the example messages, and no phone field, reaches the model step;
- the complaint, no-e-mail and no-row enquiries get no draft but still reach a person;
- a mail goes out only after the click;
- the counts do not change with the day it runs.

## What was not checked

- **No model was called.** The replies are written in advance, so the figures above say the flow's code and wiring fit the examples, not how a model does.
- No CRM, Google Sheet, Slack workspace or mailbox was reached. The parameter names of the Slack, mail, Anthropic and Google Sheets nodes were not read from the installed nodes.
- The approval click is simulated, and approves the draft as written. **Editing a draft, or writing a reply into an empty reply box, is not built:** the approval node has buttons only. The "edit or approve" wording in its request text and the empty reply box are where that step would go. No mail reached an enquirer.
- The path where both drafts fail (an empty reply box) did not occur in the n8n run or in the tests here; it was checked only by a test outside n8n that is not in this repository.
- **The file was imported from the command line, not through the editor.** The editor's import menu item, a paste on the canvas and the **Execute workflow** button were not clicked. Between the 27 Nov run and this file, most of the comments in the Code nodes were taken out, the mail dummy was changed to pass the activity on (so that the CRM activity dummy shows it), and the checker code pasted into **Check the reply** changed: comments, two error texts the checks never reach, an entry and a branch for a second language this file never used, and two entries off its jargon list (they were not platform terms; no example reply holds either). The 18 reply drafts give the same results before and after, and the 1 Dec run of this file gave the same item counts as the 27 Nov run.
- **An approve click on an empty reply box is not stopped.** **Approved with a reply?** reads only the click. In the example the simulated click never approves an empty box; with a real Slack node an owner could, and the flow has no branch for it.
- In n8n 3 only version 3.4.1 was tried, and only this example run, in which every node that reaches a real system is disabled. No such node ran in any n8n version.

## What the checks do not catch

The checks and the number removal are word lists and patterns. They stop the faults they were written for and nothing else, and the owner's click is the stop for everything below. Each line was tried on the code in this file.

- **A date or a price in words.** "next Tuesday morning" passes all seven checks: the numbers check reads figures only. The owner's click is the only stop for it.
- **A phone number typed into the message text is not taken out.** Step 3 removes card, bank and ID numbers only, so "call me on +351 000 012 101" in the message reaches the model. The phone field never does.
- **A person who is not in the routing table, or another owner by first name only.** The person check compares the full names of the owners in the routing table. "Ana Costa and John Smith will contact you" and "Ana Costa and Rui will contact you" both pass all seven checks.
- **A reason or a judgement that is not on the lists.** "your great message" and "as the fitters are busy" pass.
- **Another language that keeps the English topic word.** The language check counts common English words, and "a" is one: a Portuguese sentence with "new kitchen" in it passed all seven checks.
- **A person-first word in another form.** The five words are matched as whole words: "complaints", "complain" and "lawyers" do not stop the draft.
- **A promise or a wrong claim in words.** "a free visit to measure" and "out of stock" pass: no check reads meaning. The prompt tells the model to promise nothing; only the owner's click stops a promise.
- **A number in a form the code does not know is not taken out:** an IBAN of a country outside the 15 in the code's list (Finland and Norway are not in it), an IBAN in lower case or written with dots, a card number written with slashes, a card number without separators that fails the card check digit, and a tax number that is not right after its label ("my NIF is 123456789" stays; "NIF 123456789" goes). An e-mail address typed into the message is not taken out either. A number left in the text counts as a figure of the enquiry, so the numbers check lets a reply repeat it.
- **The nodes before the number removal hold the raw message.** n8n keeps each node's output in its execution data, so the message as it arrived, numbers included, is stored there for the nodes up to and including **Route**, and on the CRM branch after it (**A contact to write?** and the CRM upsert node). The CRM call itself sends only the contact fields, not the message.
- The enquirer's first name goes to the model, with the owner's name and the message after the numbers are taken out. The check requires the enquirer to be named, so the first name has to go in.
- **Markup typed into the form reaches the approval message as typed.** The approval text is put together from the enquiry's name, phone, topic and message as they arrived, and the draft, and the approval node's message is that text (`{{ $json.message }}`): no node in this file turns markup into plain characters. A Slack mention or a link label typed by the enquirer can show in the approval message as a real one. Read that message as text from a stranger.
