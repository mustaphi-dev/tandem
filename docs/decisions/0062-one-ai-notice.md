# 0062: One AI notice under the message box

Status: accepted
Date: 2026-12-31

Changes how [0011](0011-ai-act-classification.md) meets Article 50(1) of the EU AI Act.

## Context

Every model reply, draft, version and comparison had a small "AI" box beside the name. The owner found the boxes distracting and asked for a notice in one other place.

Article 50(1) and 50(5) ask that people are told clearly, from the first interaction, that they are dealing with AI. They do not ask for a mark on each reply. Handles can be any name, such as "Sarah", so a notice is still needed.

## Decision

- The line "Models are AI and can make mistakes" is always shown under the message box in a session. It is visible before the first message, in text, and not behind a menu.
  Amended 2026-12-31 (#296): it stays only while a session is empty. In a conversation it shows for 10 seconds when the session opens or starts, fades, and returns every 10 minutes. Its text stays available to screen readers. With reduced motion it does not fade. The owner found a permanent line distracting, and Article 50 asks for the notice at the first interaction at the latest, not all the time.
- Screen readers still hear ", AI model" at each name.
- A public page says "Includes text written by AI" below the title, because it has no message box.
- Models are still told to say that they are AI if someone asks.
- Word files still say in their details that they include text written by AI.

## Consequences

- Names and headings are quieter.
- On a phone the Synthesis tab and the Files page do not show the line. The conversation, where the line is, comes first, and a synthesis names the model that wrote it.
- In a shared session, only the layout and the logo tell a model from a person at each message.
- This is our reading of the law, not legal advice. It belongs in the legal check before a launch.
- Article 50(2), marking text so that a machine can detect it, is still open in #61.

## Alternatives

- Keep the boxes: the clearest for each reply, but the owner rejected them.
- Show the notice once and let people close it: someone who joins later could miss it.
