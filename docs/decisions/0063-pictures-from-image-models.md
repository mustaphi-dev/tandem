# 0063: Pictures from image models

Status: accepted
Date: 2027-01-01
Changed by: ADR-0069, which makes several pictures in one reply

## Context

People can connect OpenRouter and pick any of its models. Some make pictures. Tandem read only their text, so the picture was lost although OpenRouter could charge for it (#272).

AWS ends every request after 60 seconds, and a picture can take longer.

## Decision

**Service.** Pictures come from OpenRouter's image jobs, with the person's own key. The server starts a job and the browser asks for it every two seconds, so no request is long. A job is checked on the server that runs it, which can be a regional one under `openrouter.ai`. If a job can't be started, for example with zero data retention, the picture is asked for in one request, which must then finish within AWS's limit. The server downloads a finished picture only from OpenRouter's own hosts and its storage at Google, or from a public HTTPS site one of those redirects to, up to 30 MB, without the key, and knows its type from its first bytes. Errors are put in our own words. The log gets the step, the status and known technical words, never the prompt.

**Who draws.** A model that only draws makes a picture, unless the message asks for something else. When nobody in the session can do what is asked, another model the person already has gives that one reply: one of their own first, then an included one (#309). This also holds for photos the chosen models can't read, the synthesis and trying again. The reply has that model's name, and the chosen models stay as they are. One that also writes does so only when the message asks for it. An included model reads each message for that, in any language, and for the shape. In a round of several models where nobody was named, a model that only draws sits out a message that asks for no picture. Models that only draw never write the synthesis.

**What it is told.** The first message is sent as it was written. Later, an included model turns the chat into one description. If that fails, the person's own message is sent. To change a picture, the last one is sent along.

**Shape.** A shape the person asks for is sent. If the model lacks it, the closest one is used and the reply says so. If none was asked for, the model decides.

**In the chat.** A picture is a 220 px square, cropped, and so is its placeholder. Opening it shows the whole picture on a dark page with **Download** and **Close**.

**In the synthesis.** When a message asks for a picture from the chat in the synthesis, an included model reads which one (#307). If nothing else is asked, Tandem adds the picture at the end as a new version and no model writes, so this works with only an image model. If text is asked for too, the model that writes gets the exact line for each picture. Tandem adds one it left out and removes a picture address that is neither in the last version nor asked for. A version with a picture made by AI has the AI label. On a public page of a session, the synthesis shows only pictures that models made.

**Storage.** The browser makes the picture at most 1920 px and about 450 KB and saves it in `tandem.draft_images`, where photos already are. It goes when its file, session or account is deleted. In a temporary session it stays in the tab. Each picture is named by the message that has it, so a save from a tab that hasn't seen it yet doesn't remove it.

**Shared sessions.** Members can load the pictures and photos in the session, and a guest's own are now uploaded. Before this, guests saw none and their photos were lost.

**Public pages.** A picture a model made has no label of its own. It had "Made with AI" below it until the owner had that removed on 2027-01-01. So did "Includes content made with AI" under the title of every public page. "AI can be wrong." stays at the bottom, and each reply still has its model's name and logo. What people attached stays private, also if a message calls it a model's picture.
A page shows only the pictures that existed when the owner published or updated it. So nobody can name a picture in a message and add it after the owner has looked. The server keeps a picture only if a message has it attached and it was not deleted.

**Marking.** Every picture is saved with the IPTC value `trainedAlgorithmicMedia` in its XMP data.

## EU AI Act

Limited risk. Article 50(2) asks that AI-made images can be detected by a machine, and 50(4) that deepfakes are visibly labelled. Our mark in the file is our reading of the first. For the second there is nothing on a public page, so whoever publishes a deepfake has to say so themselves. The voluntary Code of Practice expects a signed record and an invisible watermark too. Some models add those, but making the picture smaller removes a signed record. This belongs in the legal check before a launch.

## Consequences

- A reload while a picture is being made loses it, and it may still be charged.
- Stop ends the wait, not the job at OpenRouter.
- The mark is removed by anything that strips a file's details.

## Alternatives

- Ask for the picture in one request each time: simpler, but slow models would fail at 60 seconds.
- Ask for it inside the chat reply: works only for models that also write.
- Keep OpenRouter's link: nothing to store, but it isn't ours to keep alive or delete.
