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

## Tests

Use Node.js 24 to run the test suite. Live requests are mocked.

```sh
node --test tests/*.mjs
```
