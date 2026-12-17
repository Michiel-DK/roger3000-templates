# Check an AI message against its facts (light, n8n)

`message-check-light.json` is an n8n workflow you import. A model wrote a message (an alert, a report line, a post). This workflow checks the message against the facts it was written from, before anyone sends it. It uses no model: regular expressions, word lists and counts. The same message gets the same answer on every run, and nothing is billed or sent anywhere.

Once you have imported it, edit the word lists in the Code node as you like.

## In and out

Another workflow calls it (Execute Workflow Trigger) with two inputs. **Publish the workflow first:** an unpublished workflow called by id fails with "Workflow is not active and cannot be executed" (see "Try it").

| input | what |
|---|---|
| `message` | the text to check |
| `facts.numbers` | a list of the numbers and date parts the message may use, e.g. `[120, 150, 20]` for "from 120 to 150 on 20 November"; leave out the 20 and the message fails |
| `facts.must_mention` | a list of names that must appear: who acted, the campaign, the field |
| `facts.must_not_mention` | a list of names that must not appear: other people, other fields |
| `facts.facts_give_reason` | `true` when the facts give a reason; then "because" and the like are allowed. Left out means `false` |

**Settings** (one Edit Fields step) passes these to **Check the message** (one Code node), which returns, per message:

- `{ pass: true }`, or
- `{ pass: false, failed: [[check, why], ...], facts_line }`, for example `failed: [["numbers", "figure not in facts: 180"]]`. On a fail, send the facts line (or your own sentence built from the facts), not the message.

Put an IF on `pass` after the call.

**Bad input is an error, not a pass.** The Code node stops the run with one error that names the field, and the item number counted from 0, when:

- `message` is missing or empty;
- `facts` is missing, or has none of the four keys (keys with other names are ignored);
- `must_mention` is left out (give `[]` if no name has to appear): a misspelt key would otherwise switch the names check off;
- `numbers`, `must_mention` or `must_not_mention` is not a list (one text such as `"Anna Lee"` instead of `["Anna Lee"]`);
- `facts_give_reason` is not `true` or `false`;
- `numbers` and `must_mention` are both empty, so there is nothing to check the message against.

For example: `"facts" is missing: map it to an object with numbers, must_mention, must_not_mention and facts_give_reason. [item 0]`. One bad item stops the whole call, so the other items in that call get no answer either.

`numbers` or `must_not_mention` left out counts as an empty list. With no `numbers`, every figure in the message fails.

## The five checks

| check | fails when |
|---|---|
| numbers | a figure in the message is not in `facts.numbers` (`1.200,50`, `1,200.50` and `1200.5` are the same figure) |
| names | a `must_mention` name is missing, or a `must_not_mention` name is there (case-insensitive, whole words, accents ignored: Zoë = Zoe, Paweł = Pawel) |
| length | the message is not one sentence of 12 to 40 words |
| reasons | a causal word ("because", "due to", "as a result", ...) without `facts_give_reason` |
| judgement | a judgement word ("good", "worrying", "risky", "unfortunately", ...) |

The two English word lists are at the top of the Code node. English only. To switch a check off, remove its name from `LIGHT_CHECKS` in the Code node, for example `'length'` if your messages are longer than one sentence.

## What the figure means

On our 224 saved English test cases, written for these checks, it stopped 108 of the 111 faulty messages and none that should pass. That is not a rate measured on real messages. The same cases through the full seven checks stop 111 of 111. The test cases are not included in this template.

It does not catch:

- jargon, or a message in the wrong language (the full version's language check; the 3 of 111 it misses here are these);
- the wrong direction of a change ("raised" when the budget went down);
- anything not in the facts you give it: a wrong claim in words, a name that is in neither list;
- a minus sign: `35` passes against a fact of `-35`;
- figures in the wrong place or in words: "from 150 to 120" passes against the facts 120 and 150, and so does "one hundred twenty";
- a short name inside a longer one: `must_mention: ["Lee"]` is satisfied by "Hanna Lee". Give full names in both lists. (`["Anna Lee"]` is not satisfied by "Hanna Lee", and `must_not_mention: ["Anna Lee"]` does not stop "Anna Leeson".)

It stops some messages that are right:

- a word that starts with a judgement word: "Badge" fails as `judgement word: Bad` (the list matches a stem plus up to three letters), so a campaign called "Good Deals" never passes;
- "since" used for a date ("since 20 November") fails as a reason word;
- an abbreviation with a full stop ("e.g.") counts as a second sentence.

Other n8n templates check AI answers too, some with a second model as judge; at least one ([n8n template 18728](https://n8n.io/workflows/18728), read 23 Nov 2026) also checks numbers without a model. This one has no model step at all.

## Try it

The Manual Trigger path runs three invented inputs through the same Settings and Code nodes: one passes, one has a wrong number (180), one names the wrong person. Delete the path once your own flow calls the workflow.

**In the editor only.** Open the workflow and run **Try it: run by hand** (the **Execute workflow** button). The command line cannot run this path: `n8n execute --id msgCheckLight001` starts the workflow at **When called by another workflow**, with no input, and stops with `"message" is missing or empty: map it to the text to check. [item 0] [line 95]` (exit 1; seen on 10 Dec 2026 in n8n 2.47.7, 2.49.7 and 3.4.1).

**From the command line, with the caller.** `n8n/workflows/call-message-check-light.json` is a second, small workflow: a Manual Trigger, the same three messages in a Code node, and an **Execute Workflow** node that calls this check by its id, `msgCheckLight001`, as your own flow would. From the top folder of this repository:

```
n8n import:workflow --input=n8n/workflows/message-check-light.json
n8n import:workflow --input=n8n/workflows/call-message-check-light.json
n8n publish:workflow --id=msgCheckLight001
n8n start
n8n execute --id callMsgCheckLight --rawOutput
```

The command line's publish is applied by a running n8n: start n8n once after `publish:workflow`, wait until it prints "Editor is now accessible", stop it (Ctrl+C in a terminal), then run the caller. Without the publish, the caller stops with "Workflow is not active and cannot be executed." `--rawOutput` prints n8n's own log lines (database migrations, the task runner) before the JSON of the run: the JSON starts at the first line that begins with `{`, and the three answers are the items out of the last node, **Call the message check (light)**: the three lines below. On 10 Dec 2026 these five commands were run in Docker (the official `n8nio/n8n` image, no network, a new user folder) in n8n 2.47.7, 2.49.7 and 3.4.1, from a copy of this repository's files, and each gave those three lines. The editor's **Publish** button and **Execute workflow** button were not clicked.

Run on 23 Nov 2026 in Docker, n8n 2.47.7 (the official `n8nio/n8n` image), with no network. That run of 23 Nov says nothing about n8n 3; the runs of 10 Dec 2026 above were in n8n 3.4.1 too. A caller workflow (Manual Trigger, a Code node with the inputs, an Execute Workflow node with source "database" and this workflow's id) called the imported, unmodified workflow after it was published. The file here was rebuilt after that run: only its overview note and comments changed, and on 30 Nov 2026 it was imported again from the command line without an error (not run again). With the command line, `n8n publish:workflow` is applied only by a running n8n, so the run started n8n once after publishing. In the editor that is the **Publish** step of Setup; the editor button itself was not clicked here.

One call with three messages (pass, a wrong figure, a missing name) gave:

```
{"pass":true}
{"pass":false,"failed":[["numbers","figure not in facts: 180"]],"facts_line":"Facts: figures 120, 150, 20; names Anna Lee, Spring Sale."}
{"pass":false,"failed":[["names","not named: Anna Lee"]],"facts_line":"Facts: figures 120, 150, 20; names Anna Lee, Spring Sale."}
```

A separate call with no `facts` failed (exit 1) with this error from **Check the message**, and a call with `must_mention: "Anna Lee"` (text, not a list) failed the same way:

```
"facts" is missing: map it to an object with numbers, must_mention, must_not_mention and facts_give_reason. [item 0] [line 95]
"facts.must_mention" must be a list (an array), not string "Anna Lee". [item 0] [line 95]
```
