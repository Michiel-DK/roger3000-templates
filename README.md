# Workflow templates: check what an AI wrote before it is sent

Five templates for n8n and Make. Four of them check a message an AI model wrote against the facts it was written from, using plain code (regular expressions, word lists and counts), so the same message gets the same answer on every run. The other one, the response-time alert, is a business-hours alert for leads nobody has answered. The example data is invented: every person, campaign, lead, message and figure in the examples and tests. The vendors (n8n, Make, Anthropic, Slack, Google), the n8n template numbers the notes pages compare with, and the measured figures on the notes pages are real. Where a notes page compares with another n8n template, it describes that template as we read it on n8n.io on 23 Nov 2026; follow the link to see what it does today.

| template | what it does | file to import | notes |
|---|---|---|---|
| Message check, light (n8n) | Checks one AI-written message against your list of allowed figures and names with five checks: numbers, names, length, reasons, judgement words. No model. | [`n8n/workflows/message-check-light.json`](n8n/workflows/message-check-light.json) | [`n8n/message-check-light.md`](n8n/message-check-light.md) |
| Message check, full (n8n) | The same idea with seven checks, for a message about one change by one person to one field (who changed it, which field, plain English, no jargon). No model. | [`n8n/workflows/message-check-full.json`](n8n/workflows/message-check-full.json) | [`n8n/message-check-full.md`](n8n/message-check-full.md) |
| AI reply check (n8n) | Claude writes a one-sentence reply to a client's question; the seven checks decide whether it goes to your Slack channel or to a person. | [`n8n/workflows/ai-reply-check.json`](n8n/workflows/ai-reply-check.json) | [`n8n/ai-reply-check.md`](n8n/ai-reply-check.md) |
| Response-time alert (n8n) | Every 15 minutes, reads leads from a Google Sheet, counts how long each unanswered lead has waited in business hours only, and posts one Slack alert per late lead. | [`n8n/workflows/response-time-alert.json`](n8n/workflows/response-time-alert.json) | [`n8n/response-time-alert.md`](n8n/response-time-alert.md) |
| Message check, light (Make) | The five light checks as a Make scenario, in Make's own text functions; runs on the Free plan. | [`make/workflows/message-check-light.blueprint.json`](make/workflows/message-check-light.blueprint.json) | [`make/message-check-light.md`](make/message-check-light.md) |

Each notes page has the inputs, the outputs, what the checks do not catch, and how it was run.

The two n8n message checks each come with a caller: [`n8n/workflows/call-message-check-light.json`](n8n/workflows/call-message-check-light.json) and [`n8n/workflows/call-message-check-full.json`](n8n/workflows/call-message-check-full.json). A caller is a small workflow that calls its check by the check's id with three invented messages, the way your own flow would call it (see "Try it" on the notes pages).

## Example flows (n8n)

Four whole flows, built as examples in the `flows/` folder. Each file runs end to end on invented data from its Manual Trigger, with every node that would reach a real system disabled and a "dummy" node beside it. Each notes page says which accounts and settings a real run needs. Most node names end with a bracket that names the step the node belongs to (for example `read_enquiry`), often with `real` or `dummy` for the real node and the dummy beside it.

| flow | what it does | file to import | notes |
|---|---|---|---|
| No lead left waiting | A website enquiry: the contact is found or created once in your CRM, the owner comes from a routing table, one model call drafts a one-sentence reply, seven plain-code checks test it, and the owner approves it before it is sent. | [`flows/no-lead-left-waiting/workflow.json`](flows/no-lead-left-waiting/workflow.json) | [`flows/no-lead-left-waiting/README.md`](flows/no-lead-left-waiting/README.md) |
| Quotes out the same day | A quote request from your website form is priced from your price list in code (no model), the mail is checked by plain code (every figure from the quote, the total the sum of the lines), and the owner approves it before it is sent. A request that cannot be priced goes to the owner only; a follow-up after 3 days with no reply; a job in the calendar once the quote is accepted and has a job date. | [`flows/quotes-out-same-day/workflow.json`](flows/quotes-out-same-day/workflow.json) | [`flows/quotes-out-same-day/README.md`](flows/quotes-out-same-day/README.md) |
| Documents filed, and who is late | Client uploads are filed in the client's folder once, an upload that cannot be filed goes to a person, and a client late with the documents asked for gets one reminder, which the dossier manager approves first. No model. | [`flows/documents-filed-and-chased/workflow.json`](flows/documents-filed-and-chased/workflow.json) | [`flows/documents-filed-and-chased/README.md`](flows/documents-filed-and-chased/README.md) |
| Orders in, without retyping | An order e-mail is read into customer, products, quantities and delivery date by one model call that copies words with a quote for each; code checks every quote against the e-mail, the sales owner approves, and one row per order goes to a review table. | [`flows/orders-email-read/workflow.json`](flows/orders-email-read/workflow.json) | [`flows/orders-email-read/README.md`](flows/orders-email-read/README.md) |

Three limits of these example flows, each stated on the notes pages concerned. Text typed by a stranger (an enquiry, a name in a form, an order e-mail) goes into the approval message as typed, markup included, so the approver should read it as untrusted. The approval mail of the quotes and documents flows does not show the address the mail will go to. The documents flow sends its "upload not filed" note again on every run while the upload is still in the inbox.

## Import into n8n

1. In n8n, open a new workflow, then the **...** menu at the top right: in n8n 2.47.7 and 2.49.7 **Import**, then **From file**; in n8n 3.4.1 **Import JSON**. Pick the JSON file. If a box titled "Importing this from an AI tool?" opens, choose **Skip**. (Or open the file, copy all of it, and paste it on the empty canvas.) The names are the editor's own English text in those three versions, read from each version's Docker image on 11 Dec 2026; the runs here imported files from the command line, so these clicks were not tried in those runs.
2. Add your own credentials where a node asks for one. None of the files holds a credential: the message checks need none; the AI reply check needs an Anthropic key and Slack; the response-time alert needs Google Sheets and Slack. The example flows run without any; each notes page lists what a real run needs.
3. For the two message checks, which another workflow calls: **publish (activate) the workflow first.** A workflow called by id that is not published fails with "Workflow is not active and cannot be executed". From the command line that is `n8n publish:workflow --id=<the check's id>`, then one start of n8n (`n8n start`, until it prints "Editor is now accessible", then stop it with Ctrl+C), which applies it; the commands are on the notes pages.
4. Each message check has a **Try it: run by hand** path with three invented examples. Run it once in the editor to see a pass and two fails, then delete that path. The command line cannot run that path: `n8n execute` starts the check at the trigger another workflow calls, with no input, and stops with `"message" is missing or empty`. From the command line, import the check's caller too and run the caller (notes pages, "Try it").

## Import into Make

In Make: **Create a new scenario**, the **...** menu of the editor, **Import Blueprint**, and pick `make/workflows/message-check-light.blueprint.json`. Then add the inputs and outputs listed in `make/workflows/message-check-light.interface.json` under **Scenario inputs and outputs** (step 2 of [`make/message-check-light.md`](make/message-check-light.md)). Read "Not tested" below first: this import route was not tried.

## What was tested, and how to run the tests

The tests need Node.js and nothing else: no `npm install`, no n8n, no Make account, no network. They use only Node's built-in modules and were run on Node.js 26.3.1. From the top folder of this repository:

```
node --test test/templates.test.js test/flows.test.js
```

They read each workflow file as you would import it and run its own code: the Code node of each n8n template (with the Settings expressions in front of it, as n8n evaluates them), and the formulas of the Make blueprint through `test/make_iml.js`, a small evaluator of the Make formula functions this blueprint uses. That evaluator is not Make. On invented messages, the tests check:

- each check stops the message it is for, and the limits the notes pages state are real (for example, light lets "from 150 to 120" through when the figures were the other way round);
- bad input stops the run with an error that names the field, never a silent pass;
- the full and AI reply Code nodes hold `lib/checks/checks.js` and the language block of `lib/checks/language.js` byte for byte, and give the same verdicts as that code run in Node;
- the response-time Code node counts only business hours (weekend, holidays, a lunch break, the clock changes in London, New York and Auckland), alerts each lead once, and names the row and the fix on a bad cell;
- the Make formulas give the same verdicts as the n8n light template on the same messages;
- no template file (in `n8n/` and `make/`, the two callers included) holds a credential, an e-mail address, a token or an account id; each caller holds its check's three examples and calls its check's id. The example flows hold no credential and no token; their e-mail addresses are invented ones on the example domains (`example.com`, `example.org`, `example.net`), which `test/flows.test.js` checks.

The last test in each file fails if too little ran (fewer than 50 cases in `test/templates.test.js`, fewer than 250 checks in `test/flows.test.js`), so a loop over nothing cannot pass.

`test/flows.test.js` runs the four example flows in `test/n8n_standin.js`, a stand-in for n8n that runs Code, If and Merge nodes the way n8n does and throws on anything else. It is not n8n. For no lead left waiting it requires, node by node, the item counts n8n 2.47.7 gave on 27 Nov 2026 for an earlier version of that file; for the other three, the counts n8n gave for the file as it is here on 11 Dec 2026. For each flow it requires that the n8n run record beside the file names this very file by its sha256 and states those same counts (a test can check what the record says, not that n8n said it). Then it checks what each flow's notes page promises (see there).

**The figures on the notes pages come from somewhere else.** "111 of 111 faulty messages stopped" (full) and "108 of 111" (light) were measured on 224 saved English test cases that are **not in this repository**. They are not a rate on real messages, and you cannot re-run them from here. The tests above are the ones you can run. The same holds for the example flows: the right-answer tables on their notes pages, and the checks they say ran outside n8n, were measured on cases that are not in this repository; the n8n run records beside each flow file, and `test/flows.test.js`, are.

**Runs in n8n.** The templates ran on **n8n 2.47.7** (the official `n8nio/n8n` Docker image) between 23 and 25 Nov 2026. The example flow no lead left waiting ran on 2.47.7 on 27 Nov 2026, and all four example flow files as they are here ran on 2.47.7, 2.49.7 and 3.4.1 (all four on 11 Dec 2026; see their notes pages). The templates:

- message check light and full: imported, published, and called by id from another workflow; the three example outputs on their notes pages are from those runs, with no network (the error messages on the full page are from a run copy on 25 Nov, as that page says). The files were rebuilt after those runs, and are not byte for byte the files that ran. In the light file only the overview note and comments changed. In the full file, and in the AI reply check, the pasted checker code changed too: comments, two error texts the checks never reach, an entry and a branch for a second language that these files never used, and two entries off its jargon list (they were not platform terms; none of our saved test cases holds either). No verdict on our saved test cases changed. Because the comments changed, the line number in the full template's error message is no longer the `[line 249]` of that run; its notes page gives both. The tests here run the files as shipped. On 30 Nov 2026 both files as shipped were imported into n8n 2.47.7 again from the command line, without an error. On 10 Dec 2026 both files as shipped were imported into n8n 2.47.7, 2.49.7 and 3.4.1 with their callers, published, and called by id from the caller (the commands on their notes pages): in each version each gave the three outputs on its notes page;
- AI reply check: a copy of the file, with the three Slack nodes replaced by nodes that post nothing, was imported and run twice on its six examples with a real Anthropic API call (Claude Haiku 5.5); all twelve replies are on its notes page, including two wrong replies that passed every check. **The file as shipped, with its Slack nodes, was imported on 30 Nov 2026 from the command line without an error, and was not run;** on 1 Dec 2026 its Slack note was reworded (it now says what each of the two person nodes posts), and the file as it is here was imported into n8n 2.47.7 again, without an error, and not run;
- response-time alert: the file was imported without an error; it was run on a copy in which the Google Sheets and Slack nodes were replaced by Code nodes returning rows in the shape Google Sheets returns. Since then one error text (a missing column) and one sentence of the overview note were reworded; the file as shipped was imported again on 30 Nov 2026 from the command line without an error, and was not run.

## Not tested

- **The AI reply check and the response-time alert were not run in any n8n version as shipped**, only imported, from the command line, without an error: the AI reply check into 2.47.7 on 30 Nov and 1 Dec 2026, the response-time alert into 2.47.7 on 30 Nov 2026, and both into 2.47.7, 2.49.7 and 3.4.1 on 10 Dec 2026. The two message checks ran as shipped in all three versions on 10 Dec 2026, through their callers (above).
- **Response-time alert: no real Google Sheet was read and no real Slack message was sent.** It has never run against a real Google or Slack account.
- **AI reply check: no real Slack message was posted.** Only the Anthropic call was real. Twelve replies are an example, not a rate.
- **Make: importing the blueprint in the Make editor was not tried.** The scenario was created through Make's API on a Free plan account and its checks were run there. Whether **Import Blueprint** brings the inputs and outputs along, and whether a scenario that calls it with **Call a scenario** receives the outputs, were not confirmed.
- No template was run on real messages from a real account.
- **The example flows: imported from the command line only.** Each file as it is here was imported and run in n8n 2.47.7, 2.49.7 and 3.4.1 with every node that reaches a real system disabled. The editor's import menu was not clicked, no model was called in those runs and no real system was reached. The figures of the orders flow come from a copy of it with the model step on, run in n8n 2.47.7 (the notes pages have the details).

## Licence

MIT, see [`LICENSE`](LICENSE). Use, change and share these files; no warranty.
