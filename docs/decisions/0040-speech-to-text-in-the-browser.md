# ADR-0040: Speech to text uses the browser's own recognition

- Status: superseded by ADR-0058
- Date: 2026-12-28
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #191

## Context

People want to record a message and send it. Speech has to become text exactly as spoken.

## Options

| Option | Result |
|---|---|
| Voxtral on Bedrock (access we already have) | Tested with synthetic clips. It answered requests, translated Italian to English, invented words for silence and turned "Yes." into another sentence. Rejected. |
| Amazon Transcribe | Not tested: access is denied. The app role would need a new permission, and we would pay per minute. |
| Browser `SpeechRecognition` | No server, key, cost or dependency. Firefox only from version 160. **Chosen.** |

## Decision

The microphone replaces Send while the message box is empty. Tandem receives only text. It never receives or stores audio.
Browsers without recognition keep Send.

In desktop Chrome and Edge 135+ (and Firefox 160+), Tandem opens the microphone itself and hands that sound to the
recogniser. This gives the waveform a real level, and lets Tandem skip an iPhone that macOS has made the default microphone.
The sound is used only in the page and the microphone closes when recording ends. Other browsers use the system's default
microphone, and their waveform moves when words arrive.

## Consequences

- The browser maker may process the audio: unless recognition runs on the device, it can be sent to their servers. The privacy
  notice (#19) must say so. The browser asks for the microphone first.
- Accuracy and languages depend on the browser. The language is the browser's own.
- On Android a recording ends at the first pause, because Chrome there repeats words in continuous mode.
- The first recording may still reach an iPhone for a moment: microphone names are hidden until permission is given.
- If quality or older Firefox matters later, move to Amazon Transcribe behind the same `record` function.
