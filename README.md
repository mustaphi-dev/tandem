# Tandem

Tandem brings several AI models into a shared conversation. Assign roles, mention one or more models with `@`, or use `@all` to involve the team. Turn the results into an editable, versioned Markdown draft.

## Run locally

Serve the `dist` directory with a static HTTP server. No build step is required.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [Tandem](http://127.0.0.1:8000/) or go straight to [Integrations](http://127.0.0.1:8000/#integrations).

## Model access

The 18 built-in model families use local simulations. Optional live access uses OpenRouter through the Accounts tab. The app asks for confirmation before sending the conversation, brief and saved draft to live models. API charges may apply.

Session data stays in the browser. Live credentials stay in memory until disconnect or reload. Use HTTPS or localhost for live sign-in.

## Sessions

Add profiles under **Integrations → My models**. A new workspace session starts with no models selected. Use the dropdown below your message to choose one or more, or type a name such as `@Gemini`. Each mention adds the model to the session. Named models answer that message, and `@all` reaches the current session. Removing a model leaves its earlier replies in the conversation.

Use Command on macOS or Control elsewhere with Shift and one of these keys.

| Key | Action |
| --- | --- |
| 1 | Toggle the session sidebar |
| 2 | Toggle synthesis |
| 0 | Hide both panels or reopen both |

## Tests

Use Node.js 24 to run the test suite. Live requests are mocked.

```sh
node --test tests/*.mjs
```
