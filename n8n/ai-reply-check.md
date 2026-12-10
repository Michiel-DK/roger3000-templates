# Reply with AI, check the reply, then send it or hand it to a person (n8n)

This is an n8n workflow you import. A client asks about one change to their ad account. Claude writes a one-sentence reply from the facts of that change, and nothing else. Before anything is sent, plain code checks the reply against the same facts: no model, only regular expressions, word lists and counts. A reply that passes is posted to your Slack channel. A reply that fails is posted to a second channel for a person, with the checks it failed, the request, the facts and the draft marked "not sent".

The model only writes text. The code decides what is sent.

## The flow

1. **Start: run by hand** (Manual Trigger).
2. **Settings** (one Edit Fields node): everything you change. `send_channel`, `person_channel`, `model` (default `claude-haiku-5-5`) and `instructions`, the text the model gets before the request and the facts.
3. **Example requests** and **Request and facts**: six invented requests, one item each.
4. **Write the reply**: a Basic LLM Chain with an **Anthropic Chat Model** (thinking off, at most 300 output tokens, one call per request).
5. **Reply and its facts** puts the reply next to its own request's facts, and **Check the reply** runs the seven checks.
6. **Passed?** sends to **Send the reply**, or to **Hand to a person**.
7. **Tell a person: no reply** gets the requests the model could not answer (an error from the model, a wrong key), and those where the check stopped with an error.

## Accounts you need

- **Anthropic**: an API key, added as an Anthropic credential on **Anthropic Chat Model**.
- **Slack**: one Slack credential (a bot token that may post to both channels), added on the three Slack nodes.

## Setup

1. Import the JSON. Add the two credentials.
2. In **Settings**, set `send_channel` and `person_channel` (channel names such as `#client-replies`, or channel ids). The file holds `#client-replies` and `#replies-to-check`: examples, replace them with your own channels.
3. Click **Execute workflow**: the six examples run. The pass and fail outcomes depend on what the model writes; see "Our runs" below.
4. For real requests, replace **Start: run by hand**, **Example requests** and **Request and facts** with a Webhook or Form trigger and one new Edit Fields node that you name **Request and facts** (in the file that name is on a Split Out node, which you delete with the other two). It must output `request` (the client's text) and `facts`, as in the examples:

| facts field | what |
|---|---|
| `numbers` | every figure the reply may use, e.g. `[120, 150]`, old value first |
| `date` | the date of the change, `YYYY-MM-DD`; its year, month and day may appear too |
| `actor` | who made the change (empty when a rule made it) |
| `actorIsPerson` | `true` when a person made it, `false` when a rule did; then no person may be named |
| `people` | every person the reply could name; only the actor may appear |
| `campaign` | the name of the campaign that changed; it must be named |
| `fieldLabel` | the field that changed; it must be named |
| `glossary` | every field label; only `fieldLabel` may appear |
| `facts_give_reason` | `true` when the facts give a reason; then "because" and the like are allowed |

## The seven checks

| check | fails when |
|---|---|
| numbers | a figure in the reply is not in `numbers` or the date (a percentage the model worked out fails too) |
| actor | the actor is missing, another person of `people` is named, a person is named when a rule made the change, or the campaign is missing |
| field | `fieldLabel` is missing, or another label of `glossary` is named |
| length | the reply is not one sentence of 12 to 40 words |
| language | under 15 % of the words are common English words, or a platform term is used ("CPA", "ROAS", "ad set", "campaign", ...) |
| reasons | a causal word ("because", "due to", ...) without `facts_give_reason` |
| judgement | a judgement word ("good", "worrying", "risky", ...) |

"campaign" is itself on the jargon list: "the Spring Sale campaign" fails, "Spring Sale" passes. The instructions tell the model so; in our runs it still wrote it in 4 of 12 replies.

**Bad facts or an empty reply** fail that request on its own, with `failed: [["input", ...]]` naming the field, for example `"facts.people" must be a list (an array), not string "Anna Lee".`. The other requests in the same run still go through. That request goes to **Hand to a person**.

## The catch figure, and what it means

On our 224 saved English test cases, written for these checks, the check stopped 111 of the 111 faulty messages and none that should pass. That is not a rate measured on real messages, and not a rate measured on this model's replies. The test cases are not in this repository; the tests you can run here are in `test/templates.test.js` (see the README).

It does not catch:

- **a wrong claim built from a figure that is in the facts.** In our first run the model wrote "raised the spending limit of Garden Week by 80 percent to 100" (the rise was 25 %). 80 is in the facts, so every check passed and the reply went to **Send the reply**;
- **the wrong direction of a change.** In our second run it wrote "changed on 2026-11-23 from 240 to 300" for a limit that went from 300 to 240. It passed. The example facts do not say which number is the old one; put the old value first, and know that the check does not read the order;
- jargon that is not on its list;
- anything not in the facts you give it: a wrong claim in words, a name that is in neither `people` nor `glossary`;
- a reply of another shape. The checks fit one sentence about one change, by one actor, to one field of one campaign. Other requests need other facts and other checks.

It reads numbers the English way: `50,000` is fifty thousand, `1.2` is one point two. `12,5` and `1.200` stop.

## What it costs

Measured in our two runs (12 calls, Claude Haiku 5.5): 331 input and 45 output tokens per reply on average, and at most 300 output tokens per reply (the cap in **Anthropic Chat Model**). Multiply by the prices on Anthropic's pricing page for the model you pick; longer instructions or facts cost more. The check itself costs nothing: it is code.

## Our runs (25 Nov 2026)

In Docker, n8n 2.47.7, a copy of this workflow in which the three Slack nodes were replaced by Edit Fields nodes with the same channel and text expressions (a sink: nothing was posted to Slack). The overview note in the file ends "Tested on n8n 2.47.7.": that means these runs, with the Slack nodes replaced; the file with its Slack nodes was imported, not run. The file here was rebuilt after these runs: comments and checker text that no check reaches changed, and the twelve verdicts in the table are the same with the checker as it is here. The container could reach only an allow-list proxy that let through `api.anthropic.com` and nothing else. The six examples were run twice, on the same input:

| request | run | reply | verdict | branch |
|---|---|---|---|---|
| what changed on Spring Sale | 1 | On 2026-11-20, Anna Lee changed the spending limit for Spring Sale from 120 to 150. | pass | send |
| | 2 | the same sentence | pass | send |
| percentage on Garden Week | 1 | Zoë Müller raised the spending limit of Garden Week by 80 percent to 100 on 2026-11-21. | pass (**wrong**: 80 % is false) | send |
| | 2 | On 2026-11-21, Zoë Müller changed the spending limit of Garden Week from 80 to 100, an increase of 25 percent. | numbers: figure not in facts: 25 | person |
| why on Winter Boots | 1 | Tom Berg raised the spending limit on the Winter Boots campaign from 200 to 260 on 2026-11-18, and the facts don't give a reason for it. | language: platform jargon: campaign | person |
| | 2 | Tom Berg raised the spending limit on the Winter Boots campaign from 200 to 260 on 2026-11-18, and the facts do not record a reason for the change. | language: platform jargon: campaign | person |
| did Tom change Kids Shoes (a rule did) | 1 | The spending limit on Kids Shoes was changed on 2026-11-23, and the change was made by an automatic rule rather than by a person, so Tom Berg did not make it. | actor: rule made the change, draft names Tom Berg | person |
| | 2 | I can't confirm who made that change, but the spending limit on Kids Shoes was changed on 2026-11-23 from 240 to 300. | pass (**wrong**: the limit went from 300 to 240) | send |
| days left on Autumn Deals | 1 | Ben Ray changed the end date of Autumn Deals to 2026-12-14, so it runs until that date. | pass | send |
| | 2 | Ben Ray changed the end date of Autumn Deals to 2026-12-14. | length: 11 words, need 12–40 | person |
| is the Brand Search limit a good idea | 1 | On 2026-11-22, Paweł Nowak changed the spending limit for the Brand Search campaign from 50 to 75. | language: platform jargon: campaign | person |
| | 2 | On 2026-11-22, Paweł Nowak changed the spending limit on the Brand Search campaign from 50 to 75. | language: platform jargon: campaign | person |

Of 12 replies, 7 were stopped and 5 passed; 2 of the 5 that passed are wrong (above). All 7 stops are of replies that are true to the facts: four use the word "campaign" (the jargon check), one says the rule made the change but names Tom Berg, one gives a correct percentage (25) that is not in the facts, and one is an 11-word sentence. Four of the requests ask for something the facts do not hold (a percentage, a reason, a number of days, a judgement). The model gave no reason and no judgement in any reply; it worked out a percentage twice (once right and stopped, once wrong and passed).

The same copy also ran with hand-written replies in place of the model (one wrong figure, a reason, a named person for a rule, a judgement word, a day count): each went to **Hand to a person** with its failed check, and each person message carried its own request and facts. In a run where one of the six replies was empty, that request went to the person as an `input` failure (`"message" is missing or empty`) and the other five ran on as before.

## What was not tested

- **Real Slack.** No message was posted; the Slack nodes were replaced by sinks. The channel and text expressions were evaluated in n8n, the Slack API call was not.
- A Webhook or Form trigger in place of the examples.
- A run in any n8n version other than 2.47.7, and in n8n 3. The file as it is here was imported, not run, into n8n 2.47.7, 2.49.7 and 3.4.1 on 10 Dec 2026 (Docker, no network, from the command line), without an error.
- Other models than Claude Haiku 5.5, and more than 12 replies. Twelve replies are an example, not a rate.

## How it differs from similar templates

Unlike [21507](https://n8n.io/workflows/21507) (Claude rewrites Shopify product descriptions, then code and Slack approval) and [21670](https://n8n.io/workflows/21670) (checks scheduled Klaviyo campaigns), both as we read them on 23 Nov 2026, this one answers a client's question with seven named no-model checks and states their catch figure on saved test cases.

The workflow does not regenerate a failed reply before handing it to a person; one model call per request.
