# Check an AI message against its facts (light, Make)

`workflows/message-check-light.blueprint.json` is a Make scenario blueprint you import. A model wrote a message (an alert, a report line, a post). This scenario checks the message against the facts it was written from, before anyone sends it. It uses no model: regular expressions, word lists and counts in Make's own text functions. The same message gets the same answer on every run, and nothing is sent anywhere. It runs on the Free plan: no Make Code module, no app, no connection.

The file is the blueprint Make returned (`GET /scenarios/{id}/blueprint`) on 23 Nov 2026 for a scenario we built from code. It holds no connection, team, organization or account id, so no id had to be replaced. `workflows/message-check-light.interface.json` holds the scenario's inputs and outputs, as Make returned them as well.

## Setup

Two things were not confirmed, so check both yourself before you rely on this template:

- **UNTESTED: importing this file in the Make editor.** The scenario was created through Make's API, which sets the inputs and outputs in a separate call. Whether Import Blueprint accepts this file, and whether the inputs and outputs come with it, was not tried.
- **UNCONFIRMED: that a caller receives the outputs** (details below step 3).

1. In Make: **Create a new scenario**, then the **...** menu of the editor, then **Import Blueprint**, and pick `message-check-light.blueprint.json`.
2. Scenario settings: set scheduling to **On demand**. Then open **Scenario inputs and outputs** and add the five inputs and seven outputs listed below, with the names and types of `message-check-light.interface.json`. The import route in the Make editor was not tested here: the scenario was created through the API, which sets the interface in a separate call, so check that the inputs and outputs are there after the import.
3. Turn the scenario on. Another scenario calls it with **Scenarios > Call a scenario**, or you run it from the API with the inputs.

**UNCONFIRMED: that a caller receives the outputs.** Over the API, the run response and the execution record came back with no outputs, even for a constant. A throwaway parent with **Call a scenario** could not be configured through the API in three tries ("Scenario ID was not provided", or a server error), so the caller route was not run. The checks themselves were run in Make (below); the hand-over of their result to a caller was not shown. Before relying on it, run one message through your own **Call a scenario** and look at the module's output.

## In and out

| input | type | what |
|---|---|---|
| `message` | text | the text to check |
| `facts_numbers` | array of text | the numbers and date parts the message may use, e.g. `["120", "150", "20"]`, one number per item (one text `"120, 150"` is one item, and every figure then fails) |
| `must_mention` | array of text | names that must appear: who acted, the campaign, the field |
| `must_not_mention` | array of text | names that must not appear: other people, other fields |
| `facts_give_reason` | boolean | `true` when the facts give a reason; then "because" and the like are allowed |

The modules: **Start** (the inputs) → **Settings** (the five settings, mapped from Start, and every pattern as plain text) → **Derived** → **Checks** → **Return** (the outputs). To feed it from your own module instead of Start, change the five mappings at the top of Settings.

| output | what |
|---|---|
| `pass` | `true` when all five checks pass |
| `numbers`, `names`, `length`, `reasons`, `judgement` | empty when that check passed, else why, e.g. `figure not in facts: 180` |
| `facts_line` | `Facts: figures ...; names ....` On a fail, send this line (or your own sentence built from the facts), not the message |

Put a filter on `pass` after the call (that the outputs reach the caller is UNCONFIRMED, see Setup).

## The five checks

| check | fails when |
|---|---|
| numbers | a figure in the message is not in `facts_numbers` (`1.200,50`, `1,200.50` and `1200.5` are the same figure) |
| names | a `must_mention` name is missing, or a `must_not_mention` name is there (case-insensitive, whole words) |
| length | the message is not one sentence of 12 to 40 words |
| reasons | a causal word ("because", "due to", "as a result", ...) without `facts_give_reason` |
| judgement | a judgement word ("good", "worrying", "risky", "unfortunately", ...) |

The two English word lists are the `p_reason` and `p_judgement` patterns in Settings (the reason and judgement lists of `lib/checks/language.js` in this repository). English only.

## Credits per message

**3 credits per checked message, measured** (23 Nov 2026, Free plan): one run of this blueprint as committed used 3 operations, 300 centicredits. The three Set variables steps cost 1 each; Start and Return cost 0 in that run. On the 1,000 credits a month of the Free plan that is about 330 messages. A scenario that calls it pays for its own modules. Whether the call itself (Scenarios > Call a scenario) costs a credit was not measured.

## What the figure means

On our 224 saved English test cases, written for these checks, the light checks stopped 108 of the 111 faulty messages and none that should pass. That is not a rate measured on real messages. The same cases through the full seven checks (n8n only) stop 111 of 111. The saved cases are not in this repository. The figure comes from a JavaScript copy of these formulas. In Make, modules 1 to 4 as committed, with the Return formulas read back through a copy (see "How it was run"), gave the JavaScript copy's verdict on all 21 cases run. The committed formulas give it on all 172 cases of the earlier, smaller set of saved cases (before it grew to 224) through a small evaluator of Make formulas, which is not Make; that evaluator is `test/make_iml.js` here, and `test/templates.test.js` runs the blueprint through it on invented messages.

It does not catch:

- jargon, or a message in the wrong language (the full version's language check; the 3 of 111 it misses here are these);
- the wrong direction of a change ("raised" when the budget went down);
- anything not in the facts you give it: a wrong claim in words, a name that is in neither list;
- a minus sign: `35` passes against a fact of `-35`;
- missing facts: unlike the n8n light template, this scenario does not stop on missing or empty inputs. With every facts input empty, "Tom Berg raised the budget of Winter Sale from one hundred to two hundred euro last week." passes all five checks (the evaluator's verdict; not run in Make);
- a name written without its accents: `must_not_mention` "Zoë Müller" does not stop "Zoe Muller" here. The n8n light template folds accents; these formulas do not (the evaluator's verdict; not run in Make).

Other templates check AI answers too, some with a second model as judge; at least one ([n8n template 18728](https://n8n.io/workflows/18728), read 23 Nov 2026) also checks numbers without a model. This one has no model step at all.

## Limits found in the Make runs

- **12 names per list.** Make's `replace()` honoured one regex flag only (`/g` or `/i`; `/gi` matched nothing), so the case-insensitive name search is 12 nested replaces with `/i`, one name each. A 13th name in one list is reported as failed even when the message is right: a false stop, never a silent pass. The English saved cases use at most 11.
- A `?` or `$` inside `{{...}}` formula text failed in Make, so every pattern and every `$1` replacement is plain text in Settings. Edit them there.
- A replacement mapped from a variable whose value is empty did nothing, so the empty replacements are written in the formulas as `""`.

## How it was run (23 Nov 2026, a Make account on the Free plan, API, zone eu1)

The scenario's outputs came back empty over the API (`POST /scenarios/{id}/run` with `responsive: true`, and `GET /scenarios/{id}/executions/{id}`), even for a constant output. Whether a caller using **Call a scenario** receives them was not tested. So the verdicts below were read another way: a copy of this scenario kept modules 1 to 4 as committed and replaced Return with two Set variables steps. The first wraps each Return formula, as written, in `base64()`. The second uses the result as a broken regex, so the run fails, and Make's error message carries the encoded outputs back in the run response. The committed blueprint was then run once as it is (status success, 3 operations), and the committed file itself was created and turned on through the API (accepted, active).

The 21 saved English cases run in Make were chosen to cover every check and both verdicts (numbers with thousands, a decimal comma, `01`, a phone number with a country code, `Q4` and no numbers at all; names missing and present, 11 names in one list; two and three sentences, 51 words; a causal word; a one-word and a two-word judgement; three messages with two failed checks). No English saved case has `facts_give_reason` true, an empty name list or a judgement word with a suffix ("wisely"), so those branches are tested only by the evaluator, not in Make.

All 21 gave the same verdict in Make as the JavaScript copy. The cases themselves are not in this repository.

## Tests

`node --test test/templates.test.js` (from the top folder of this repository) runs this blueprint's formulas, as committed, through `test/make_iml.js` on invented messages, and checks that no account id, e-mail or token is in the two files. The evaluator is not Make: it knows only the functions this blueprint uses and copies what the Make runs above showed.
