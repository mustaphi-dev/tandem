# ADR-0047: Connecting an account is the agreement to send to it

Status: accepted, 2026-12-29 (#216)

## Context

The first message to a connected OpenRouter account opened "Send to OpenRouter?". The answer was kept in the browser, so private
windows, other devices and the preview site asked again. The owner found it repetitive.

## Decision

Remove the popup and its `tandem.sends` entry. Both places with a Connect button say that messages, shared context and
files go to OpenRouter and the model's provider, and that OpenRouter bills the person. A person then picks such a model themselves.
The privacy notice says the same.

## Alternatives

Keep the answer in the account instead of the browser: one popup less often, but it still repeats what the connect screen says.

## Consequences

The size and price of a message are no longer shown before sending. Prices stay in Integrations. When a long file is shortened, a
short notice says so and the message is sent.

Update, 2026-12-29 (#219): the owner found the text under the button too long. It is now one line that says who gets what is sent and who
bills, with a link to that part of the privacy notice. It is hidden once an account is connected.
