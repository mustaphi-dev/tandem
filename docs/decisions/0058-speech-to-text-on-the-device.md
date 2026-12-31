# ADR-0058: Speech becomes text on the device, with TinyASR

- Status: accepted
- Date: 2026-12-31
- Deciders: owner (chose TinyASR after trying its demo), builder (Claude Code)
- Issue: #276
- Replaces: ADR-0040

## Context

The browser's own recognition (ADR-0040) was inaccurate for the owner. How good it is depends on the browser, and the audio may go to the browser's maker. It also has to be told the language.

## Options considered

1. **TinyASR in the browser.** Apache-2.0, models included. 75 languages, about 30 to 38 MB each, and a detector for the language (4 MB). Runs in WebAssembly without a server.
2. **Amazon Transcribe.** Audio goes to a server, we pay per minute, and the app role needs a new permission.
3. **Whisper in the browser.** Its small versions are 40 MB or more, and it starts only when someone stops. One more dependency. Not tested.
4. **The `tinyasr-web` npm package.** Two days old when we looked, and by someone else.
5. **Do nothing.**

## Decision

Option 1, with the official files.

- `src/voice-files.ts` pins one version of each file with its SHA-256. `scripts/voice-files.ts` fetches and checks them. The deploy build runs it, because 1.3 GB does not belong in git. A file that is not the pinned one stops the build, and the version that is live stays.
- Tandem serves the files itself. No one else learns who records.
- `src/voice.worker.ts` runs the engine in a worker, on one thread. More threads need headers (COOP and COEP) that would affect sign-in windows and images. One thread is 5.6 times faster than speech on an Apple M3 Pro.
- `src/voice-listener.ts` decides the language. It starts with the language last spoken, or the browser's first one. The detector always names a language, and for short phrases it is often wrong ("hello" came out in Assamese on the first test). So under 4 seconds of speech only near certainty (0.9) can bring in a language the person isn't known to speak, and under 2 seconds nothing can. A language is remembered after 7 clear seconds.
- The work happens while someone speaks, and the text shows when they stop. Live words kept changing and drew attention away from speaking (the owner's test).
- On a computer, the files for the browser's language are downloaded in the background 5 seconds after the workspace opens (the owner's choice, so a new user has no wait). Not on touch screens, with data saving, on a slow or mobile connection, or with less than 500 MB free. Safari and Firefox don't tell us about the connection, so there a laptop on a phone's hotspot downloads too.
- The browser keeps the files (Cache API). The engine's memory, about 120 MB, is freed after 3 minutes without a recording.
- A recording ends after 10 minutes: TinyASR has open reports about memory in long live sessions.
- The browser's own recognition is the fallback, and the person is told first.

## Consequences

- Good: the audio stays on the device, the text is ready soon after someone stops, and names such as DeepSeek come out right.
- Bad, and accepted: everyone on a computer downloads about 40 MB, also those who never record. On a phone the first recording does. A deploy depends on GitHub and Hugging Face, and takes longer. TinyASR is seven weeks old, so its quality on real voices is mostly its own claim.
- Someone whose browser is set to another language than they speak needs a sentence or two before theirs is found, and sometimes more. Their file is then a second download.
- Catalan, Nepali, Swahili and Tagalog are detected but have no model. The closest supported language is used.
- To update: change the version, sizes and hashes in `src/voice-files.ts`.

## Security and compliance impact

- WebAssembly in a worker. The engine's only import is a clock, so it cannot reach the network, the page or storage.
- The build fails on any file that differs from its SHA-256.
- No audio leaves the device, and no voiceprint is made: the detector gives a language, not a person. The language of the last recording is kept in local storage as `tandem.spoken`.
- The files say nothing about a person and nothing is read back from them for another purpose. After a recording, storing them is strictly necessary for what the person asked (PECR regulation 6, ePrivacy Article 5(3)). Before one, that is less certain: they are part of the app the person opened, but not of something they used yet. Ask a lawyer before a public launch. The privacy notice says when they are stored.

## How we will know it was right

The owner finds recorded messages right without editing most of them. Revisit if phones are too slow or run out of memory.
