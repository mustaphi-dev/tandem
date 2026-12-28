# ADR-0011: Where each Tandem AI feature sits under the EU AI Act, and what Tandem must do

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #59 (from the PR #53 review). Related: #60 (AI label), #61 (owner decision on marking), #67 (AI label on drafts),
  #68 (marking in exports)

This is a compliance record written by an agent, not legal advice. Points a lawyer should confirm
are listed under "Not verified".

## Context

The repo's EU rules say every AI feature needs an ADR that names its AI Act category
(`.claude/skills/eu-compliance/references/eu-law.md:70`). Tandem has none. This ADR covers the
whole product at once.

### Sources, and what was read

Fetched on 2026-12-19. Paragraph and point numbers below are the ones I read in these files.

| Ref | Source | Read |
|---|---|---|
| G1 | Commission Guidelines on Article 50, C(2026) 7702 final, 5 Nov 2026. https://ec.europa.eu/newsroom/dae/redirection/document/131215 | Full PDF, 51 pages |
| G2 | Code of Practice on Transparency of AI-Generated Content. https://ec.europa.eu/newsroom/dae/redirection/document/129555. G1 footnote (43) gives its publication date, 10 June 2026 | Section 1, Commitments 1 and 2 |
| G3 | Digital Omnibus on AI, Council text PE-CONS 30/1/26 REV 1, 8 July 2026. https://data.consilium.europa.eu/doc/document/PE-30-2026-REV-1/en/pdf | Points (5), (7), (20), (38), (39), (40) of Article 1, recital (38) |
| G4 | Amazon Bedrock, "Watermarking in Amazon Bedrock". https://docs.aws.amazon.com/bedrock/latest/userguide/watermarking.html | Whole page |
| G5 | AI Act article text from https://artificialintelligenceact.eu (Art 3, 6, 25, 50). **Not an official site.** | Art 50, Art 3 definitions |
| G6 | Anthropic, "How Claude marks AI-generated content". https://support.claude.com/en/articles/16266773-how-claude-marks-ai-generated-content | Whole page |
| G7 | OpenRouter API docs: chat completions reference, provider selection, `openapi.json` (https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion.md, https://openrouter.ai/openapi.json) | Searched for "watermark" |

EUR-Lex returned an empty HTTP 202 page to `curl` on 2026-12-19 (for both
`eli/reg/2026/1744/oj` and `CELEX:32024R1689`). So the official consolidated AI Act and the
published Omnibus were **not** read. Where this ADR quotes an article, the wording comes from G1
(which quotes the Act), from G3 (the amending text itself), or from G5 (unofficial).

### What Tandem's AI does today

- **Replies.** People write in a session and one or more models reply. Included free models run
  on Amazon Bedrock (`server/bedrock.ts:9-28`, the 10 models in `verified`, line 39). Three more
  are listed but off unless `TANDEM_MODELS` names them: Claude Sonnet 5.5, GPT-5.5 and Grok 4.7
  (`server/bedrock.ts:29-37`). People can also connect their own OpenRouter account
  (`server/api.ts:375-400`, `server/oauth.ts`). Both paths use the same `POST /api/reply` and
  `POST /api/synthesis` routes (`server/api.ts:337-338`).
- **Synthesis drafts.** A model writes and updates a shared Markdown draft
  (`core/prompt.ts:8-9`). People accept or reject tracked changes (`src/components/Review.tsx`)
  and can download it (`src/components/DraftPanel.tsx:288`).
- **Session titles.** On `main`, titles come from the first message without AI (`titleFrom`,
  `src/store.ts:594`). PR #53 adds a model-written title (`src/title.ts` on
  `agent/48-session-titles`), cut to at most 6 words and 60 characters (`src/title.ts:47-53` there).
- **Search.** Today it is a keyword query to Wikipedia; no AI is involved (`server/search.ts:4-19`).
  #46 fixes relevance. The owner decided #45 on 2026-12-19
  (https://github.com/mustaphi-dev/tandem/issues/45#issuecomment-7872000752): included models will
  search the web through AWS AgentCore Web Search when the model decides to, with no Search button.
  #47 builds it.
- **Photo input.** Some models accept images. All models output text only
  (`server/bedrock.ts:51-52`, `output_modalities: ['text']`).
- **Imported and simulated turns.** Imported transcripts are shown with an "Imported" badge
  (`src/components/Transcript.tsx:67-76`). Older sessions can hold turns marked "Simulated"
  (`Transcript.tsx:91-92`), which were canned text from `core/simulation.ts`, not a model. Nothing
  passes `simulate` to `runRound` any more (`src/store.ts:602-605`), so Tandem no longer creates them.

How a model reply looks: the handle in bold (`Transcript.tsx:66` for saved replies, `:187` while
streaming), a vendor logo that screen readers skip (`src/components/Avatar.tsx:6`
`aria-hidden="true"`, `:15` `alt=""`), and a "Live" badge (`Transcript.tsx:91-92`, `:188-189`).
Nothing says "AI". Handles are chosen by the user and can be a person's name: `src/models.ts:63`
blocks only `you`, `all`, `assistant`, `user`, `bot`, `me`, `model`, `ai` and `human`. The reply
instruction does not tell models to say they are AI when asked (`core/prompt.ts:7`).

## Options considered

1. **One product-wide ADR** (this one): one place for Tandem's role, every feature's category,
   and which duties are met or open. Later AI features add a row. Cons: it is long.
2. **One ADR per feature.** Matches the rule's wording, but repeats the role and duties analysis
   each time and spreads the gaps across files.
3. **Do nothing.** Breaks the repo rule, and leaves Tandem with nothing towards what G1
   para (148) expects from a provider that has not signed the Code of Practice: a demonstration
   of how it complies with Art 50(2), (4) and (5), for example a gap analysis against the Code.

## Decision

Record the classification below as Tandem's position: Tandem is the **provider** of an
interactive and text-generating AI system, nothing in it is prohibited or high-risk, and the
Article 50(1), 50(2) and 50(5) duties apply. The `production` deployment is publicly reachable
today (owner, 2026-12-19), so **these duties apply now** (see "Dates"). **None of them is met on
`main` today.**

- **Met once PR #63 merges** (#60, open and not merged on 2026-12-19): 50(1), through a visible
  "AI" label on every chat reply, and 50(5) for those replies.
- **Partly met even then:** 50(5) also covers what Tandem shows elsewhere. Synthesis drafts, draft
  history and disagreements carry no "AI" label (#67), and neither do exports (#68).
- **Open:** 50(2) marking, **pending the owner's answer in #61**, which the owner has not given
  yet. This ADR does not decide it. Marking in exports (#68) waits on #61.

## Why

### Tandem's role

**Provider of an AI system, for every feature, including models reached through a user's own
OpenRouter account.**

- Art 3(3), as quoted in G1 para (10): providers are those "that develop AI systems, or have them
  developed, and place them on the Union market or put them into service under their own name or
  trademark, whether for payment or free of charge".
- G1 para (11) gives Tandem's case almost word for word: "a company provides a generative or
  interactive AI application (e.g. a chatbot, image generator, AI agent) on the Union market under
  its own name or trademark to consumers … The company is a provider responsible for compliance
  with the transparency obligations in Article 50(1) and/or (2) AI Act, regardless of whether the
  AI system is provided for free or for payment and regardless of whether the provider is
  established or located in the Union or in a third country."
- **Own-account OpenRouter models do not change this.** The user brings the account and picks the
  model, but the interface that shows the reply, the prompt Tandem builds (`core/prompt.ts`) and
  the name on the app are Tandem's. Para (11) covers users who use the system "without the need
  for modifications or additional components". The user does not develop or rename anything.
  Para (12) also says authority over a system "does not necessarily require technical control",
  which is about deployers, not a reason to move the provider role to the user. I found no
  paragraph in G1 that treats "bring your own key" differently. A lawyer should confirm this.

**Not a provider of a general-purpose AI model.** The full Art 3(3) (G5, unofficial) reads:
"'provider' means a natural or legal person, public authority, agency or other body that develops
an AI system or a general-purpose AI model or that has an AI system or a general-purpose AI model
developed and places it on the market or puts the AI system into service under its own name or
trademark". (G1 para (10) quotes only the AI-system part.) So a model provider is whoever develops
the model or has it developed. Tandem trains, fine-tunes and
releases no model; it calls models others built. G1 para (11) adds that a company that modifies an
existing system "e.g. with new training data" becomes a provider of the new system. Tandem does
not do that either. So the model duties in Art 53 and 55 do not apply. (The planner cited G1
para (27) for this. Para (27) says Art 50 "does not explicitly apply to GPAI models" and
encourages model makers to add marks. It supports the marking discussion, not the role.)

**Users.** Art 3(4), as paraphrased in G1 para (12): deployers are those "using AI systems under
their authority, unless the use is for a personal non-professional activity". People who use
Tandem for work are deployers. G1 para (19) says purely personal use is outside the Act for the
user (for example "students using AI to write their homework"). Para (20) adds that this does not
remove the provider's duties: "The system as such remains within the scope of the AI Act as
regards the obligations of providers". Deployers carry Art 50(3) and 50(4). Tandem would also be a
deployer if it used its own system for work, for example to publish AI-written text.

### Each AI feature

| Feature | Category | Reason and source |
|---|---|---|
| Model replies, included Bedrock models | Art 50 transparency: interactive (50(1)) and text-generating (50(2)) | Interactive: people write, the system answers in turn. G1 para (30) needs an AI system that interacts directly with people "one-time exchange … or multi-turn"; chatbots are its first example (after para (31)). Generative: G1 para (57) covers systems "generating synthetic … text content". Not prohibited (no Art 5 practice). Not high-risk (no Annex III purpose; see Art 6 below) |
| Model replies, own-account OpenRouter models | Same as above | Same system, same interface; see "Tandem's role" |
| Synthesis drafts | Art 50(2) | The draft is a model's rewrite and summary of the conversation. G1 examples after para (92): "AI-generated summaries of text; paraphrasing or rewriting text that changes style, structure and meaning" need marking. Accepting tracked changes does not help: the standard-editing exception (para (90)) is for AI that only polishes "existing content", and the human-review exception exists only in 50(4) (para (130) iii) |
| Session titles (#48, PR #53) | Outside 50(2) as short text; disclosure is covered by the reply row | G1 para (68): "Outputs generated in the form of a short sequence of numbers, symbols or letters (e.g. single words, image captions, alt-text, UI labels and icon-scale graphics, image captions and other data labels)" fall outside 50(2). Titles are capped at 6 words and 60 characters. G2 Sub-measure 1.1.2 also exempts "very short text" from watermarking, and G2's glossary defines it as "text shorter than 200 tokens". One tension: PR #53's prompt asks for a title that "summarises the conversation" (`src/title.ts:8` on `agent/48-session-titles`), and G1's examples after para (92) list "AI-generated summaries of text" as needing marking. Para (68) and the 200-token line are the more specific rules for a 6-word output, so this ADR's position is: **PR #53 needs no change for the AI Act**. Listed for a lawyer under "Not verified" |
| Search (Wikipedia today) | Not an AI system | Keyword lookup and list (`server/search.ts:4-19`). G1 para (30) i excludes non-AI rule-based mechanisms; even AI search that only retrieves is outside 50(1) (G1 list after para (31): "AI-enabled search and retrieval of information without generating or modifying content") and outside 50(2) (para (65): output that "merely reproduces existing content"). Replies that use the results are covered by the reply row |
| Search, live web (#47, planned: AWS AgentCore Web Search, called by the model when it decides to, #45) | To be decided in ADR 0010 | If the provider returns page extracts, same as above. The model's choice to search is part of the reply system, so the reply row covers it. If Tandem shows an **AI-written** summary of results directly, that text is under 50(2). ADR 0010 must say which |
| Photo input | No separate category | Input only; no image, audio or video output (`server/bedrock.ts:51-52`). The new Art 5(1)(ba) and (bb) bans (G3 Art 1 point (7)) concern systems that generate or manipulate intimate images of real people or child sexual abuse material. Tandem generates no images |
| Imported transcripts | None | Text the user brings from elsewhere. Tandem does not generate it; G1 para (65) |
| Old "Simulated" turns | None | Canned text, not an AI system (G1 para (30) i: "rule-based quick message answers"). No longer produced. PR #63 shows its "AI" badge on these turns too (`src/components/Transcript.tsx:89` on `agent/60-ai-label`). That over-labels canned text, which is harmless: the law asks for disclosure of AI, not for its absence on non-AI text |

### Duties

| Duty | Applies? | What Tandem does today | Gap |
|---|---|---|---|
| **Art 4** AI literacy, as replaced by G3 Art 1 point (5) | Yes, to providers and deployers | Nothing written down | The rule now says providers "shall take measures to support the development of AI literacy of their staff and other persons dealing with the operation and use of AI systems on their behalf" and "does not require … any specific level". A short owner note is enough: #61, question 4 |
| **Art 5** prohibited practices | No | No manipulation, social scoring, emotion recognition, biometric categorisation or image generation | None. New bans (ba), (bb) apply from 2 Dec 2026 (G3 Art 1 point (40)(a)) and do not touch text-only systems |
| **Art 6 and Annex III** high-risk | No | Tandem's stated purpose is general collaboration with models (`GOAL.md`). It makes no decisions about people | None today. If a user uses Tandem for hiring or grading, that is the user's use. Tandem must not market it for an Annex III purpose: the intended purpose includes "promotional or sales materials and statements" (G5 Art 3(12), unofficial). Annex III rules apply from 2 Dec 2027 (G3 Art 1 point (40)(b)) |
| **50(1)** tell people they are talking to AI | Yes | **Not met on `main`.** Handle, `aria-hidden` logo, "Live" badge; no "AI" text; models are not told to admit being AI | **#60 (PR #63, not merged on 2026-12-19).** The visible "AI" label is the control that meets 50(1). PR #63's prompt sentence ("If anyone asks whether you are a person, say you are an AI model.") is a best-effort backup for para (40): a model may ignore an instruction, especially an own-account model Tandem does not control, and para (40) also covers questions about "the origin of the interaction" and people "likely to be misled", which one sentence does not guarantee. G1 para (38) says unclear signals and "generic references to 'assistant'" are not enough. The "obvious" exception must be read "restrictively" (para (45)) and cannot be relied on where the public, including people with lower AI literacy, can use the system (para (45), second bullet). Its own list of cases where the exception fails includes "AI chatbots embedded in online platforms … they may perceive as human-generated". Para (40) requires disclosure "where the AI system is being asked questions relating to its nature". Invited people see AI replies next to human messages under user-chosen names, so this applies to them too (para (143): every person's first interaction counts) |
| **50(2)** machine-readable marking and detection of AI text | Yes, for replies and drafts | No marks. None of the 10 included models watermarks (see "Marking facts"). Exports carry no AI marker: the draft download (`DraftPanel.tsx:288`), the session Markdown export, which labels model turns "(live)" without saying AI (`src/session.ts:86-87`), and the workspace backup (`src/store.ts:389-395`) | **Open, pending the owner: #61.** Both parts are needed: a mark and a way to detect it (G1 para (70)). Marking in the Markdown export is #68, which waits on #61 |
| **50(3)** emotion recognition, biometric categorisation | No | Tandem does neither | None |
| **50(4)** label deep fakes, and AI text published to inform the public on matters of public interest | Not Tandem's duty today | Falls on deployers (users) who publish (G1 para (111), (130)-(132)) | Becomes Tandem's duty if Tandem itself publishes AI-written text. #61 question 3 asks about an optional visible line in downloads to help users |
| **50(5)** clear, distinguishable, accessible, at first interaction | Yes, to whatever 50(1) and 50(2) show | **Not met on `main`.** See 50(1) | #60 must be visible text with an accessible name. #60 covers chat replies only: synthesis drafts, draft history and disagreements have no "AI" label (#67), nor do exports (#68). G1 para (142): information hidden in a manual or menus is not "clear"; para (144): no extra accessibility rules beyond existing law |

### Marking facts

**Included Bedrock models (G4, re-fetched 2026-12-19).** G4 lists the Bedrock models that
watermark. Its text rows are Claude models (on by default, cannot be switched off), OpenAI GPT-5.4
to GPT-6.2 (off by default) and xAI Grok 4.3, 4.6 and 4.7 (off by default). The only Amazon rows
are Nova 2 Sonic and Nova 2.5 Sonic, for speech.

| Tandem model (`server/bedrock.ts`) | In G4? | Marks text? |
|---|---|---|
| GPT-OSS 120B, DeepSeek V3.2, Mistral Large 3, Pixtral Large, Nova 2 Lite, Nova Pro, Qwen3 Next 80B, Qwen3 VL 235B, Kimi K3.1, MiniMax M2.5 (the 10 on by default) | No | No |
| GLM 5, Qwen3 Coder Next, Amazon Ergo, Nemotron 3 Super, Gemma 3 27B (on by default from 2026-12-28, ADR-0043) | No, by the rows above; not fetched again | No |
| Claude Haiku 4.5 (off until Anthropic's form is submitted) | Yes, default On | Yes, always |
| Claude Sonnet 5.5 (off unless in `TANDEM_MODELS`) | Yes, default On | Yes, always |
| GPT-5.5 (off unless in `TANDEM_MODELS`) | Yes, default Off | Only with header `x-openai-watermark: true` on each request. G4 says the header works on Converse and InvokeModel |
| Grok 4.7 (off unless in `TANDEM_MODELS`) | Yes, default Off | Only with a top-level `watermark: true` body field, and never at temperature 0. G4 says the field works with "the Responses API and the Chat Completions API" |

For #61 option B: Tandem calls Bedrock through `@ai-sdk/amazon-bedrock` 5.0.161, which posts to
`/converse` and `/converse-stream` (`node_modules/@ai-sdk/amazon-bedrock/dist/index.js:2811,2926`).
G4 lists Converse for the OpenAI header. For the Grok field it names only "the Responses API and the
Chat Completions API"; it does not say Converse fails. Converse accepts model-specific fields in
`additionalModelRequestFields`, and the SDK exposes it (`dist/index.js:1582`). **Whether Bedrock
passes `watermark` through Converse that way is undocumented and untested.** How to check: send one
Grok 4.7 request with `providerOptions.amazonBedrock.additionalModelRequestFields = { watermark: true }`
and see whether Bedrock rejects it (G4 says a non-Boolean value gets a 400, so a 200 is a weak sign
it was accepted), then confirm the mark with xAI's detection once Tandem has access. The fallback
is to call Grok through Bedrock's Chat Completions API, which G4 documents. Tandem sets no
temperature today (`server/bedrock.ts:128-133`, `server/api.ts:388-391`), so the "no mark at
temperature 0" limit does not bite.

G2's glossary puts "very short text" at under 200 tokens, exempt from the watermark measure
(Sub-measure 1.1.2). That covers titles and may cover some short replies. It does not cover drafts
or longer replies.

Detection for all three is limited: Anthropic, OpenAI and xAI each offer it to eligible or approved
organisations only (G4; G6 "private preview"). G2 Sub-measure 2.1.2 allows restricted detection
for free-form text watermarks, so this does not by itself fail the Code. G2 Measure 1.1 says one
watermark layer is enough for free-form text, "given that free-form text cannot transport
metadata", and that marks "may be implemented … by an upstream model provider", while the
provider keeps responsibility. G1 para (74) says the same.

**Own-account OpenRouter models (G6, G7).**

- **Claude:** G6 says Claude's watermark "is applied at the model level, which means it's present
  no matter which Claude product or surface the text comes from", and that output through AWS,
  Google Cloud and Microsoft Foundry carries it. OpenRouter routes Claude to one of these or to
  Anthropic. So Claude replies through OpenRouter very likely carry the mark. Not tested.
- **OpenAI and Grok:** the OpenRouter chat completions reference and `openapi.json` contain no
  "watermark" parameter (searched 2026-12-19). The only watermark option found in OpenRouter's docs
  is for one video model. **Unknown** whether OpenRouter forwards the `x-openai-watermark` header
  or a `watermark` body field. How to check: ask OpenRouter support, or send one request with each
  and run the result through OpenAI's or xAI's detection, once Tandem has access.
- **Every other model:** no marking documented. Treat as unmarked.

### Dates

| Date | What | Source |
|---|---|---|
| 2 Feb 2025 | Art 5 bans apply | G3 Art 1 point (40)(a) |
| 2 Aug 2026 | Art 50 applies to every in-scope system on the market, whenever it launched | G1 para (153) |
| 2 Dec 2026 | Marking (50(2)) deadline, but only for systems "placed on the market before 2 August 2026" (new Art 111(4), G3 Art 1 point (39)(b)). Art 5(1)(ba) and (bb) bans apply | G3; G1 para (153) |
| 2 Dec 2027 | High-risk rules for Annex III systems | G3 Art 1 point (40)(b)(i) |

**Tandem is publicly reachable now.** The owner answered on 2026-12-19, recorded on #19
(https://github.com/mustaphi-dev/tandem/issues/19#issuecomment-7871699283) and on PR #64
(https://github.com/mustaphi-dev/tandem/pull/64#issuecomment-7871699468): "the `production`
deployment is reachable by the public today." This replaces the earlier note on #19
(https://github.com/mustaphi-dev/tandem/issues/19#issuecomment-7865508632) that Tandem was "in its
build phase, with no live users". So:

- G1 para (11): providers must meet 50(1), (2) and (5) "at the latest when those systems are placed
  on the market or put into service". A public deployment is in service, so 50(1), 50(2) and 50(5)
  **apply now**. Every gap in "Duties" is a current gap, not a task for a later launch.
- The Art 111(4) extension does not help either way. It covers only systems "placed on the market
  before 2 August 2026", and even for those the 50(2) deadline was 2 December 2026, which has passed.
- When the deployment first became public is not known. Repo history cannot show it: commit
  20c54df, two minutes after the first commit, imports a finished app of 46 files. It does not
  change what applies today; it changes only how long the gaps have been open.

**Fines** (G1 para (152)): up to EUR 15 million or 3% of worldwide turnover; for SMEs and
start-ups, "whichever is lower". G3 Art 1 point (38) extends the "whichever is lower" rule to small
mid-caps. Authorities weigh the circumstances, including cooperation (para (152)), and commitments in line
with an adequate code of practice can count as a mitigating factor (para (149)). A provider that has not signed is "expected to demonstrate
how they have complied with their obligations under Article 50(2), (4) and (5) AI Act through
other adequate means", for example "a gap analysis that compares the measures they have implemented
with the measures set out by a code of practice" (para (148)). This ADR is **not** that yet: it
classifies features and lists gaps, but does not compare Tandem's measures with each of the Code's
measures. It is a first step towards it.

### UK and US position

From the `uk-compliance` and `us-compliance` skills, run on 2026-12-19:

- **UK:** no AI-specific duty found. The only AI rule in the skill is automated decisions with
  legal or similarly significant effects (`.claude/skills/uk-compliance/references/uk-law.md:98-102`,
  DUAA). Tandem makes no decisions about people. The UK has no equivalent of Art 50. The EU rule is
  stricter, so building to it covers the UK.
- **US:** no AI-specific duty found in the skill. Its only AI rule is automated decisions about
  people, such as California's ADMT rules
  (`.claude/skills/us-compliance/references/us-law.md:14,75`). Tandem makes none. Outside the
  skill's reference, I checked the California AI Transparency Act. The statute site
  (leginfo.legislature.ca.gov) returned HTTP 403, so I relied on a law-firm summary (Morrison
  Foerster, 1 Oct 2026). It says SB 1000 (enacted 30 Sep 2026) removed the one-million-user
  threshold, so any provider of a generative system that is publicly accessible in California may
  be covered. Its marking duties cover "image, video, and audio content", not text. Tandem
  generates text only, so I found no duty for Tandem today. This changes if Tandem adds image,
  audio or video generation. Not checked: other state chatbot-disclosure laws (for example Utah's
  and California's bot disclosure laws). #60's "say you are AI when asked" line points the same
  way as those laws.

## Consequences

- Good: one written position on role, categories and duties, a first step towards what G1
  para (148) expects from a provider that has not signed the Code. PR #53 and #60 can proceed
  without waiting on this ADR.
- Bad, and open now: on `main` today Tandem meets none of Art 50(1), 50(2) and 50(5), and the
  `production` deployment is public, so these are current gaps. 50(1) is met once PR #63 (#60)
  merges; 50(5) is then met for chat replies, but not for drafts (#67) or exports (#68). 50(2)
  stays unmet for replies and drafts until the owner decides #61, and may not be reachable for the
  10 free models without changing them (#61 options C or D).
- Follow-up work:
  - #60: visible "AI" label on every model reply and the "say you are AI when asked" instruction.
  - #61: owner decision on marking; the answer goes into this ADR or a successor.
  - #67: "AI" label on synthesis drafts, draft history and disagreements.
  - #68: mark the AI-written parts of the Markdown export, after #61.
  - ADR 0010 (#47): say whether any AI-written search summary is shown directly.
  - Improver (`harness-change`): `eu-law.md` G rows are out of date (line 66 still says
    "proposed"; line 67 "not re-verified"). The sources above can update them.
  - Rebuild `docs/INTERVIEW.md` once the owner accepts this ADR.

## Security and UK compliance impact

None from this ADR: it changes no code, stores nothing and adds no service. If #61 picks an outside
watermarking service (option D), users' text would go to one more company, which needs its own ADR
and a privacy notice update (#19). G1 para (94) says marks must not identify the person who made
the content. UK position as above: no AI-specific duty found.

## How we will know it was right

- #60 merged: every model reply shows "AI" with an accessible name, and a test asserts it.
- #61 answered, and the chosen marking is recorded here with evidence (a request with the header or
  field, and a detection result where access exists).
- Revisit when any of these happens:
  - image, audio or video generation is added (Art 50(2) for those media, Art 5(1)(ba) and (bb),
    and California's AI Transparency Act);
  - a feature makes or supports decisions about people, such as hiring, grading or credit (Annex III);
  - Tandem itself publishes AI-written text (Art 50(4));
  - an EU standard or Commission implementing act for text marking appears, or G1 or G2 is revised
    (G1 para (155));
  - Tandem shows an AI-written search summary (#47);
  - the included model list in `server/bedrock.ts` changes, or OpenRouter documents watermark
    pass-through;
  - Tandem signs the Code of Practice.

## Not verified

- **The AI Act's official text and the published Omnibus.** EUR-Lex returned an empty HTTP 202
  page. Art 3(12), 25 and 50 wording came from G5, which is not official. The Omnibus was read in
  the Council's final text (G3), whose header reads "REGULATION (EU) 2026/…"; the number
  2026/1744 comes from `eu-law.md:65` and was not checked against the Official Journal.
- **Own-account models keep Tandem as provider.** My reading of G1 para (11); no paragraph covers
  "bring your own key" directly. A lawyer should confirm.
- **When the `production` deployment first became public.** The owner says it is public today; the
  start date is unknown. It does not change which duties apply now.
- **Grok's `watermark` field through Converse** (`additionalModelRequestFields`): undocumented,
  no request made. See "Marking facts" for the test.
- **OpenRouter watermark pass-through** for OpenAI and Grok: unknown (see "Marking facts").
- **Claude through OpenRouter carries the mark:** from G6's general statement, not tested.
- **Whether detection access is available to Tandem** from Anthropic, OpenAI or xAI: not asked.
- **US state laws:** the California AI Transparency Act from a law-firm summary only; other state
  chatbot laws not checked.
- **For a lawyer:** the role question above; whether "technically feasible" (G1 para (81)) can
  excuse unmarked text from the free models, given that marked models exist on the same platform
  and para (81) says feasibility "is not dependent on the specific resources … of individual
  providers"; whether the "obvious" exception could ever apply to Tandem (this ADR assumes not); and whether a
6-word session title written to "summarise" the conversation is short text outside 50(2) (para (68),
G2 under-200-token "very short text") or an "AI-generated summary" that needs marking (G1 examples
after para (92)). This ADR takes the first view.
