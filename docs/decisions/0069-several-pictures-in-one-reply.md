# 0069: Several pictures in one reply

Status: accepted
Date: 2027-01-01

Adds to ADR-0063.

## Context

Someone asked for three variants of a picture and got one picture with three panels. Asking for "separate photos, not as one" gave one picture again (#331). A reply could hold only one picture, nothing read how many were wanted, and the image model got one description with all the variants in it.

## Decision

**How many.** The included model that reads whether a message wants a picture also reads how many, in any language: a number, or "several" when the message gives none. Three dogs in one picture, a collage and a comic with four panels are one picture.

**What each shows.** An included model writes one description for each picture from the whole chat, so variants that another model worked out are used one each. With "several", it works out the number from the chat.

**Changes.** After a reply with several pictures, the first check also reads which one is meant ("the second one"), and the change starts from that picture. Before, it was always the last one.

**Making them.** Each picture is its own job, four at a time. They come in one reply, in the order they were described. If some fail, the others stay and the reply says how many were made and why the rest failed. If all fail, the reply failed and can be tried again. Stop ends all of them, and no new ones start.

**At most 20 in one reply.** Each picture is paid for by the person's account, and a model can misread a number. The reply says so, and asking again gives more.

**In the chat.** They share one row, also on a phone. When they would get too small, the row scrolls sideways.

## Measured on 2027-01-01

With the included models that Tandem uses for this, and invented chats:

- How many, and which one: 112 of 114 readings as expected, over 38 messages in five languages. The other two were "several" for "one picture for each season", and 12 for "a sticker sheet with 12 stickers".
- The descriptions: the right number, from the right earlier pictures, in 106 of 108. Both misses were "change the last two": one mixed up the numbers, because it got a shortened list, and it now gets the whole one. The other described all three, and Tandem now drops those that the first check did not name.

No real image model was used.

## Consequences

- Several pictures cost several times as much. The reply shows them, not the price.
- Stop, or a reload, also loses pictures that were already finished in that reply.
- An image model that gets a picture with panels can still make panels again. The description tells it not to.

## Alternatives

- Ask the image model for several at once: few models can, and they would all get the same description.
- One reply for each picture: a long chat, and other models would answer each one.
- A button for the number: one more thing to set before sending.
