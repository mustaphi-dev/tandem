# ADR-0056: Continue a reply that outlives one request

- Status: accepted
- Date: 2026-12-30
- Deciders: owner (approved retrying and explaining), builder (Claude Code)
- Issue: #270

## Context

The owner's planner searched the web and then failed with "Connection closed before the response finished." The code allowed 120 seconds. Measured on preview: a reply that sends data is ended after 60 seconds, and looks like a normal close. One that sends nothing is cut after about 28 seconds. AWS documents 60 seconds for one hosting-compute request.

## Options considered

1. **Continue in a new request.** The browser asks again with the text so far.
2. **A background job with polling or a socket.** No limit, but new infrastructure, state and costs for a rare case.
3. **Only a clearer message.** The person still has no reply.
4. **Do nothing.**

## Decision

Option 1.

- The server stops a request at 55 seconds and sends a comment line every 10 seconds, so a model that thinks quietly is not cut at 28.
- A reply cut before any text is asked again without a web search, with the pages already found. One cut in the middle goes on from its last whole line. Models started an unfinished line again, so that line is dropped, and a last line written twice is kept once.
- At most four requests for one reply. Then: "This model took too long to answer. Try again, or choose a faster one." A provider's own error is not tried again.
- The log has the model, the kind of error and the seconds. Never the text.

## Consequences

- Good: slow models finish, and a failure says why.
- Bad, and accepted: each continuation is another paid request that sends the prompt again, on the person's account or allowance.
- Follow-up work: option 2 if many replies need more than one request.

## Security and UK compliance impact

No new data, store or processor. Text found on the web is marked as untrusted when it is sent again. The log line holds no personal data.

## How we will know it was right

"Reply ended early" lines are rare in the logs, and people stop seeing the connection message.

## Amendment, 2027-01-01 (#302)

A reply that reached the token limit of one request ended with "Reply reached the output limit". It now goes on in the next request, like one that ran out of time. One request to an included model may write 8,000 tokens instead of 3,000. At most ten requests for one reply instead of four, which only stops a model that never ends. Measured: Mistral Large 3 wrote 1,500 numbered lines, about 15,500 tokens, without a gap or a repeat.
