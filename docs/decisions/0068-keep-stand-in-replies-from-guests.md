# 0068: Keep replies from models that stand in for a guest

Status: accepted
Date: 2027-01-01

Adds to ADR-0012.

## Context

When no model in a session can do what a message needs, such as read a photo, another one answers (#309). It does not join the session. ADR-0012 stores a guest's model replies only under the names of the session's own models. So when a guest sent a photo and another model answered, the server dropped the reply and said that all was well. The guest lost it on reload, and the others never saw it (#327).

## Decision

**The server also stores a guest's reply under a name from Tandem's own list of models,** with or without a number: "GPT", "Mistral-2". Every other name is still refused, such as "Sarah".

**A guest is only offered a stand-in with such a name.** A model that the guest named themselves is passed over for an included one, so no reply is shown and then lost.

## Consequences

- An editor can write text by hand under the name of a model that is not in the session. They already could, by adding that model first, and ADR-0012 accepts it. The text gets the AI label either way.
- An editor still cannot make text appear under a person's name.

## Alternatives

- No stand-ins for guests, with a message that says why: nothing to trust, but a guest's photo then gets no answer where the owner's does.
- Add the model to the session: the reply would be kept, but the guest would change everyone's choice of models.
- Have the server record every reply itself: proof of who wrote it, but a large change (option 3 in ADR-0012).
