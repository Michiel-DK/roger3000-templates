# Check an AI message against its facts (full, n8n)

`workflows/message-check-full.json` is an n8n workflow you import. A model wrote a message (an alert, a report line, a post). This workflow checks the message against the facts it was written from, before anyone sends it. It uses no model: regular expressions, word lists and counts. The same message gets the same answer on every run, and nothing is billed or sent anywhere.

Once you have imported it, edit the word lists in the Code node as you like. The Code node is the seven checks of `lib/checks/` in this repository (`checks.js`, then the language block of `language.js`), pasted byte for byte; `test/templates.test.js` checks that they are still equal. English only: asking the pasted code for another language throws.

## In and out

Another workflow calls it (Execute Workflow Trigger) with `message` and `facts`. **Publish the workflow first:** an unpublished workflow called by id fails with "Workflow is not active and cannot be executed" (see "Try it"). The facts are the shape `lib/checks` reads:

| facts field | what |
|---|---|
| `numbers` | the numbers the message may use, e.g. `[120, 150]` |
| `date` | the date of the change, e.g. `2026-11-20`; its year, month and day may appear too |
| `actor` | who made the change |
| `actorIsPerson` | `true` when a person made it, `false` when a rule did (then no person may be named) |
| `people` | every person the message could name; only the actor may appear |
| `campaign` | the campaign (or other object) that changed; it must be named |
| `fieldLabel` | the field that changed; it must be named |
| `glossary` | every field label; only `fieldLabel` may appear |
| `facts_give_reason` | `true` when the facts give a reason; then "because" and the like are allowed |

**Required:** `numbers`, `people`, `glossary`, `actorIsPerson` and `fieldLabel`, and `actor` when `actorIsPerson` is `true`. A missing one stops the run with an error that names it (see "Bad input" below); `numbers: []`, `people: []` and `glossary: []` are allowed. `campaign`, `date` and `facts_give_reason` may be left out; without `date`, a figure of the date in the message (the 20 of "20 November") fails the numbers check. One `message` with its `facts`, the first of the three examples in the file and in the caller (it passes):

```json
{
  "message": "Anna Lee raised the spending limit of Spring Sale from 120 to 150 euro on 20 November.",
  "facts": {
    "numbers": [120, 150],
    "date": "2026-11-20",
    "actor": "Anna Lee",
    "actorIsPerson": true,
    "people": ["Anna Lee", "Tom Berg"],
    "campaign": "Spring Sale",
    "fieldLabel": "spending limit",
    "glossary": ["spending limit", "end date"],
    "facts_give_reason": false
  }
}
```

**Settings** (one Edit Fields step) turns these and the message into ten fields. There is no `language` field: the template is English only, and the code fixes it to `en`. There is no field for agreed terms either: the code runs with an empty list (`allow: []`), so only the facts' own words (campaign, field, names) are masked before the jargon check.

**Check the message** (one Code node) returns, per message:

- `{ pass: true }`, or
- `{ pass: false, failed: [[check, why], ...], facts_line }`, for example `failed: [["numbers", "figure not in facts: 180"]]`. On a fail, send the facts line (or your own sentence built from the facts), not the message.

Put an IF on `pass` after the call.

**Bad input is an error, not a pass** (since 25 Nov 2026). Before the checks run, the Code node stops the run with one plain English error naming the field when: `message` is missing or empty; `facts` is missing; `numbers`, `people` or `glossary` is missing or not a list; `actorIsPerson` is not `true` or `false`; `actor` is empty while `actorIsPerson` is true; `fieldLabel` is missing or empty; `actor`, `campaign`, `fieldLabel` or `date` is not text; `facts_give_reason` is given and not `true` or `false`. For example: `"facts.people" must be a list (an array), not string "Anna Lee". [item 0]`. Settings passes the caller's keys without defaults (and with conversion errors ignored), so a left-out key reaches the Code node as empty. One bad item stops the whole call. None of our 224 saved English test cases (not in this repository, see below) is rejected. Before, an empty `actor` or `fieldLabel` passed that check silently (run on 23 Nov: actor `""` and `people` empty, a message naming Tom Berg passed).

Run on 25 Nov 2026 in Docker, n8n 2.47.7 (the official `n8nio/n8n` image), `--network none`, through the try-it path of a run copy with one input each: no `facts`, no `message`, `people` as text, `fieldLabel` empty, `actor` empty, `actorIsPerson` left out, `facts_give_reason: "no"`. Each stopped with its error, for example `"facts.actorIsPerson" must be true (a person made the change) or false (a rule did), not null. [item 0] [line 249]`; the unchanged good input passed. The line number is that of the file as run; the file here was rebuilt since (comments in the pasted checker changed), so the same error now ends `[line 251]` (seen on 2 Dec 2026 with this file imported unchanged, in n8n 2.47.7 and 3.4.1; every bad-input error comes from the same line).

## The seven checks

| check | fails when |
|---|---|
| numbers | a figure in the message is not in `numbers` or the date (`-35` and `35` are different figures) |
| actor | the actor is missing, another person of `people` is named, a person is named when a rule made the change, or the campaign is missing |
| field | `fieldLabel` is missing, or another label of `glossary` is named |
| length | the message is not one sentence of 12 to 40 words |
| language | under 15 % of the words are common English words, or a platform term is used ("CPA", "ROAS", "ad set", "campaign", "daily budget", ...) |
| reasons | a causal word ("because", "due to", "as a result", ...) without `facts_give_reason` |
| judgement | a judgement word ("good", "worrying", "risky", "unfortunately", ...) |

The word lists are in the Code node, in `LISTS.en` and `JARGON`. "campaign" is itself on the jargon list: "the Spring Sale campaign" fails, "Spring Sale" passes.

## How full differs from light

On our 224 saved English test cases (they are not in this repository), written for these checks (not a rate measured on real messages), the full seven checks stop 111 of 111 faulty messages; light stops 108 of 111. The 3 that only full stops all fail the language check, which light leaves out: two messages in another language (English stopword share 5 % and 0 %), and one with platform jargon (`cpa`).

Not in any saved case; each checked with one call of full and one of light on the same message and facts:

- `35` against a fact of `-35`: full stops it (`figure not in facts: 35`), light lets it pass (light ignores the minus sign);
- a person named when a rule made the change: both stop it (full: `rule made the change, draft names Anna Lee`; light: `named but not in the facts: Anna Lee`). The difference is who fills the list: full reads `actorIsPerson` and `people`, light needs every person written into `must_not_mention`;
- light takes two name lists you fill yourself; full takes the facts shape above, so it fits a message about one change by one actor to one field of one campaign. A message of another shape needs light, or facts mapped into this shape.

## What the figure means

On our 224 saved English test cases, written for these checks, it stopped 111 of the 111 faulty messages and none that should pass. That is not a rate measured on real messages, and light stops 108 of 111 on the same cases. The saved cases are not in this repository; the tests you can run here are in `test/templates.test.js` (see the README).

It does not catch:

- jargon that is not on its list;
- the wrong direction of a change ("raised" when the limit went down): no check here reads direction;
- anything not in the facts you give it: a wrong claim in words, a name that is in neither `people` nor `glossary`;
- an empty `campaign` (allowed, as some saved cases have none) or an empty `actor` when a rule made the change: those parts of the check are then not run.

It reads numbers the English way: `50,000` is fifty thousand, `1,200.50` is 1200.5 and `1.2` is one point two. So `50,000` against a fact of `50` stops. A number written the European way stops even when it is right: `12,5` (a decimal comma) never matches a fact, and `1.200` reads as 1.2. Write `12.5` and `1200` or `1,200`.

A jargon term inside a name the facts give is not counted: campaign "Brand Campaign" or field "daily budget" passes the language check, because the code masks the facts' own words before it looks for jargon (`allow: []`). On the 224 saved cases this changes no verdict.

Other n8n templates check AI answers too, some with a second model as judge; at least one ([n8n template 18728](https://n8n.io/workflows/18728), read 23 Nov 2026) also checks numbers without a model. This one has no model step at all.

## Try it

The Manual Trigger path runs three invented inputs through the same Settings and Code nodes: one passes, one has a wrong number (180), one uses platform jargon (CPA). Delete the path once your own flow calls the workflow.

**In the editor only.** Open the workflow and run **Try it: run by hand** (the **Execute workflow** button). The command line cannot run this path: `n8n execute --id msgCheckFull0001` starts the workflow at **When called by another workflow**, with no input, and stops with `"message" is missing or empty: map it to the text to check. [item 0] [line 251]` (exit 1; seen on 10 Dec 2026 in n8n 2.47.7, 2.49.7 and 3.4.1).

**From the command line, with the caller.** `n8n/workflows/call-message-check-full.json` is a second, small workflow: a Manual Trigger, the same three messages in a Code node, and an **Execute Workflow** node that calls this check by its id, `msgCheckFull0001`, as your own flow would. From the top folder of this repository:

```
n8n import:workflow --input=n8n/workflows/message-check-full.json
n8n import:workflow --input=n8n/workflows/call-message-check-full.json
n8n publish:workflow --id=msgCheckFull0001
n8n start
n8n execute --id callMsgCheckFull --rawOutput
```

The command line's publish is applied by a running n8n: start n8n once after `publish:workflow`, wait until it prints "Editor is now accessible", stop it (Ctrl+C in a terminal), then run the caller. Without the publish, the caller stops with "Workflow is not active and cannot be executed." `--rawOutput` prints n8n's own log lines (database migrations, the task runner) before the JSON of the run: the JSON starts at the first line that begins with `{`, and the three answers are the items out of the last node, **Call the message check (full)**: the three outputs below. On 10 Dec 2026 these five commands were run in Docker (the official `n8nio/n8n` image, no network, a new user folder) in n8n 2.47.7, 2.49.7 and 3.4.1, from a copy of this repository's files, and each gave those three outputs. The editor's **Publish** button and **Execute workflow** button were not clicked.

The earlier runs were on 23 Nov 2026, in Docker, n8n 2.47.7 (the official `n8nio/n8n` image), `--network none`, by hand. These runs of 23 Nov say nothing about n8n 3; the runs of 10 Dec 2026 above were in n8n 3.4.1 too. Three runs; the first two print the three outputs below:

- **The try-it path:** `n8n execute` starts this workflow at the Execute Workflow Trigger, not the Manual Trigger, so the run used a temporary copy without that trigger node (nothing else changed).
- **Called by another workflow:** a throwaway caller (Manual Trigger, the same examples, an Execute Workflow node with the template JSON passed as a parameter) called the unmodified template. This route passes the JSON itself, which a user does not do.
- **Called by id, as a user would (23 Nov 2026):** a caller (Manual Trigger, a Code node with three messages, an Execute Workflow node with source "database" and this workflow's id) failed with "Workflow is not active and cannot be executed" while the template was only imported, and again right after `n8n publish:workflow`. The CLI's publish is applied by a running n8n: after `n8n publish:workflow` and one `n8n start` (stopped after 45 s), the same caller got the first two outputs below; its third input names the wrong person (Ben Ray for Anna Lee) and got `{"pass":false,"failed":[["actor","actor Anna Lee not named"]],...}`, the same output the second run got through a JSON-parameter caller with the same three inputs. In the editor that is the **Publish** step of Setup; the editor button itself was not clicked here.

The three outputs:

```
{"pass":true}
{"pass":false,"failed":[["numbers","figure not in facts: 180"]],"facts_line":"Facts: figures 120, 150, 2026-11-20; changed by Anna Lee; campaign Spring Sale; field spending limit."}
{"pass":false,"failed":[["language","platform jargon: cpa"]],"facts_line":"Facts: figures 120, 150, 2026-11-20; changed by Anna Lee; campaign Spring Sale; field spending limit."}
```

## Tests

`node --test test/templates.test.js` (from the top folder of this repository) runs this workflow's Settings and Code nodes, out of the JSON file, on invented messages, and checks that the Code node still holds `lib/checks/checks.js` and the language block of `lib/checks/language.js` byte for byte. See the README for what it covers.
