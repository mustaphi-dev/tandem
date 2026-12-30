# ADR-0054: Roles set who answers, in what order, and who does what

- Status: accepted
- Date: 2026-12-30
- Deciders: owner (asked for roles to set the order, approved the plan), builder (Claude Code)
- Issue: #270

## Context

Models answered in the order "Answers first" and the model picker gave, whatever their roles. Each knew its own role but not the others', was told to finish the whole job itself, and got one turn. In test rounds on `main` with a planner, a maker and a critic, all three wrote the same email and the same function.

## Options considered

1. **Four fixed steps: Plan, Research, Make, Review.** The first version of this PR did this. The owner rejected it: the order was still hardcoded, the step showed as a second label ("Researcher · Research"), and planning before the facts were known gave plans that never caught up.
2. **The list is the order.** A small model reads all roles together and sorts the list once, when they change. The person can drag.
3. **A small model orders the models for each message.** It fits the task better, but adds a wait to every message, and the order changes without a visible reason.
4. **Only the person sorts.** No guessing, but the owner wants the role to decide.
5. **A list of words to place custom roles.** The owner rejected word lists in ADR-0035: they miss other wording and languages.
6. **Do nothing.**

## Decision

Option 2. It replaces ADR-0034: "Answers first" is gone, with or without roles.

- Built-in and typed roles are read the same way. Once the person moves a model, Tandem no longer sorts that session. If the roles cannot be read, the list stays as it was.
- The same reading says what each role does for the others: prepare, make or check. The person does not see it. It only decides what each model is told, and who may send work back. No role, or one that was not read, counts as make.
- @ mentions of several models also follow the list.
- A model whose reply failed is named as missing to those after it. In the owner's test a critic reviewed a plan that was never written.
- When several models are asked and one has a role, each is told who does what and does its own part. With nobody to make it, the first one does the whole job. A model asked alone, and Parallel, work as before.
- A model that checks can send work back by ending its reply with @ and the maker's name. Code allows this once for each message. The limit is for waiting time and loops, not tokens.
- What each part must not do is said last, after the message it is about. Said only above it, planners wrote the work themselves and critics rewrote it.

- With nobody to make it, a researcher checks the facts behind the first reply. The Researcher preset now asks for facts, limits and existing standards. Before, it asked for a test design, so it planned user studies.
- A technical short form or product name is looked up first, exactly as the person wrote it. Models made up a meaning for "MCP" and the others repeated it. Each model sees which sites the others looked up, because without that they "corrected" checked facts from memory. Only site names are passed on, so text in a web address cannot act as an instruction.
- A failed or empty search now says it proves nothing. Models had read it as "this does not exist".
- A reviewer looks a product, tool or version up before it says that it does not exist. Told only in words, models that were sure of themselves did not search. So for included models the server makes a review begin with a choice: a web search, or "nothing to look up". A model that ignores the choice still gets its answer through. OpenRouter does not document a way to require its search, so models on the person's own accounts only get the written rule.
- Only the last model may ask the person something, and only when the next step needs it.
- Work that was corrected is folded into one line above the correction. The person saw two full plans and had to work out which one counts. Nothing is deleted.
- The comparison card (ADR-0021) is made only in Parallel and shows only differences. One after another, each model has read the others and disagrees in its own reply, and the card compared a complaint with work that already answered it. Cards made before this stay saved but are not shown.
- The last model before the reviewers answers the whole question, and its role is the point of view it does that from, not the subject. Before, a researcher, an accountant and a critic each gave their own part, and nobody said how to open the cafe. If something was already made, the last one only fills what is still open.
- Links under a reply take one line: up to three sites, each a link, and a button for the rest. The same page under two addresses or titles is listed once. AWS asks that "citations and links" are displayed, so the site names are links and not plain text. AWS does not say whether links behind a button count as displayed.
- Models give dates only when the person asked for them or gave them. The Planner preset asked for dates, so it made them up.

Measured on 2026-12-30 with GPT-OSS 120B, Mistral Large 3, DeepSeek V3.2 and Claude Haiku 4.5, on made-up requests:

- Mistral Large 3 put a researcher, a planner and a reviewer in that order 32 of 32 times, whatever order they were given in, and 28 of 32 before the prompt said that a plan rests on facts. For ten teams with built-in and typed roles in five languages, given in three orders each, it chose the expected order 26 of 30 times, in about 0.6 seconds. The other four put an engineer before a planner or a designer, which can be right too.
- A planner or researcher left the work to the maker 54 of 60 times.
- A critic sent back broken, incomplete or invented work 47 of 50 times. It left good work alone 36 of 39 times.
- Asked to plan an MCP, a planner, a researcher and a devil's advocate named the real standard in 8 of 8 rounds, against 0 of 8 before. They asked the person nothing, against about five questions a round.

In 8 more rounds with search, no reply made up a date. In one of them the reviewer wrongly said that something the others had looked up does not exist, and the plan was changed to match.

That led to the forced choice above. Four included models reviewed three correct answers about newer products, twice each. They wrongly denied a real thing in 5 of 24 reviews before, and in 2 of 24 after. They searched in 4 of 24 before and in 23 of 24 after. One of the three requests was reworded between the two runs. An invented product was still caught 8 of 8 times. On the older check, with the final wording, critics sent bad work back 51 of 53 times and left good work alone 36 of 39 times.

Five questions to teams of specialists only, three rounds each: the last reply before the reviewer covered 28 of 60 listed needs before it was told to answer the whole question, and 45 of 60 after. The weakest was the accountant on the repair cafe, 3 of 15 before and 5 of 15 after. Teams that had a planner or a writer covered 23 of 24 before and 22 of 24 after. A model judged against the list. A first judge without a list passed every reply, so its result was dropped.

These are small samples, and one model judged the planner results.

## Consequences

- Good: the reply to a request is one finished piece of work, planned and checked, not three versions of it.
- Bad, and accepted: a technical request uses about three searches a round, and four when a reviewer is an included model. Each counts 10,000 tokens of the person's allowance and costs about $0.03 (ADR-0041). A needless correction now and then adds one reply. Sessions that already have roles can answer in a new order. The wording is tuned on four models, and others may follow it less well.
- Follow-up work: none.

## Security and UK compliance impact

The names and descriptions of the roles in a session go to an included model on Amazon Bedrock, also in a session that uses only the person's own accounts, as titles and summaries already do. The privacy notice says so. The answer is untrusted: it counts only as an order with every model once and one of three words for each. The server accepts only those three from an invited editor. EU AI Act: no new category, see ADR-0011. No decision about a person is made, and every reply keeps its AI label (Art 50).

## How we will know it was right

People rarely move a model after Tandem sorted the list. Revisit if they often do, or if corrections often change nothing that matters.
