# 0066: Each model reads as much as it can

Status: accepted
Date: 2027-01-01

Replaces the single limit of ADR-0025 for connected models.

## Context

Every model got at most 120,000 characters of a chat and its files, whatever it could read. OpenRouter lists 489 models: half read 1,000,000 tokens or more, about 2,500,000 characters, and 17 read under 40,000 tokens, which is less than we sent. The owner wants no limits of our own on people's connected accounts (#317).

## Decision

**A connected model gets what it can read.** The size comes from OpenRouter's model list. Room is kept for the answer, and characters are counted carefully: 2.5 to a token in Latin script, 0.8 in others. A model that reads little gets less than before, so its provider no longer refuses a long chat.

**At most 1,000,000 characters.** The first words have to come within the 60 seconds one request has. Measured with 806,000 characters: 14 seconds.

**Messages before summaries.** The summary of a long chat drops details. A model with room gets the older messages themselves, as many as fit, and the summary for the rest.

**A refusal is tried once more at 120,000 characters,** because a provider can count more tokens than we did. So is a reply that timed out before its first word.

**Included models stay at 120,000.** Every token comes from the person's one-time allowance, and a full-size prompt would use a quarter of it.

## Consequences

- Long chats and files use more of the person's own OpenRouter balance: up to about 250,000 tokens for each model and reply. Short chats cost what they did.
- A long prompt takes longer to answer, up to about 15 seconds before the first word.

## Alternatives

- No maximum: the largest prompts would time out.
- Let people set the size: one more setting for something that the model list already says.

## Compliance

The same content goes to the same recipient the person chose. More of the chat is sent at once. Nothing new is stored.
