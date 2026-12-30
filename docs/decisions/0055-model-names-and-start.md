# ADR-0055: Short real names for models, and new sessions keep the models chosen last

- Status: accepted
- Date: 2026-12-30
- Deciders: owner (asked for both), builder (Claude Code)
- Issue: #270

## Context

A saved model got its family's name, and a number when that was taken by any other saved model. The third GPT was "GPT-3", which reads as an old OpenAI model. A new session always began with the first saved model.

## Options considered

1. **The full name everywhere,** with `@Claude-Opus-5-6` as the mention. Exact, but the owner found the mention odd, and most sessions have one Claude.
2. **The shortest name that tells a model apart in its session.** Worked out when shown, so nothing stored changes.
3. **Rename the stored handles.** Needs a migration of every session, reply, role and card.
4. **Do nothing.**

## Decision

Option 2.

- One Claude is "Claude". With a second one they are "Claude Opus" and "Claude Sonnet", and the version shows only when it is the difference. A name the person typed stays.
- The handle stays the stored identity. Labels are worked out from the models in the session and those that wrote in it, so they also change on earlier replies. Text inside messages does not change.
- Models read the same names as people. Old numbered mentions still work.
- The exact model shows in the model picker, in Shared context, and on hover or tap on the name in the chat.
- `library.start` keeps the models chosen last, in order. A new session begins with them and with no roles. A new account has none, so it begins with the included GPT. Changes in a session someone else owns are not kept.

## Consequences

- Good: names are true and short, and a person picks their models once.
- Bad, and accepted: the same model from two accounts is "Claude Opus 5.6" and "Claude Opus 5.6 2". Typing one @mention in a new session also makes that model the start of the next one.
- Follow-up work: show the account in place of that last number if people connect the same model twice.

## Security and UK compliance impact

Names come from model providers and are untrusted: line breaks, mentions and markup are removed, and length is limited. `library.start` holds handles that are already in the settings record of the account, and is deleted with that record.

## How we will know it was right

Nobody asks which model a name means. Revisit if people often change the models of a new session.
