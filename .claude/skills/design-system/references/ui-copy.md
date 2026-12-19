# UI copy

The best interface needs the least explanation. If a screen needs a paragraph to explain how to use it, fix the design, not the text.

GOV.UK's guidance for interface text: put the important words first and drop any unnecessary words. This applies to headings, input labels and link text (verified 2026-12-19, GOV.UK Service Manual, "Writing for user interfaces").

## Cut these

| Slop | Instead |
|---|---|
| "Welcome to your dashboard! Here you can see all your invoices and manage your account." | Page title: "Invoices". Nothing else. |
| "Click the button below to get started on creating your first project." | Button: "Create project" |
| "This field is where you enter your email address." | Label: "Email" |
| Subtitles that repeat the title ("Settings: Manage your settings") | Title only |
| "Easily", "simply", "seamlessly", "powerful", "effortlessly" | Delete the word |
| "Oops! Something went wrong 😅" | "We couldn't save your changes. Try again." |
| "Are you sure you want to do this action?" | "Delete 'Q3 report'? This can't be undone." with buttons "Delete report" and "Cancel" |
| Tooltips on obvious controls | Remove them. Tooltips only for icon-only buttons and genuinely unclear terms. |
| Feature tour pop-ups on first visit | Show sample data or a single hint at the moment it matters |
| Long empty-state paragraphs | One line and one button: "No invoices yet." [Create invoice] |

## Rules

- **Labels are nouns, buttons are verbs.** Button text says what happens: "Save changes", "Send invoice", "Delete account". Not "Submit", "OK", "Yes".
- **Front-load.** Put the key word first: "Billing settings", not "Settings for your billing".
- **Sentence case** everywhere: "Create new project", not "Create New Project".
- **No full stops** on labels, buttons, headings or single-sentence helper text.
- **Helper text only when needed,** under the field, one short sentence: format ("For example, 27 3 2007"), or why you ask for something sensitive.
- **Errors say what to do:** "Enter an email address like name@example.com", not "Invalid email".
- **Same word for the same thing** everywhere. If it is a "project" in the nav, it is not a "workspace" in the settings.
- **Use the users' words,** not internal jargon or database names.
- **Numbers as digits:** "3 invoices", not "three invoices".
- **Contractions are fine** ("can't", "won't") and read more naturally.
- **No exclamation marks** except for rare, real celebrations.
- **No emoji** in product UI unless the brand is deliberately playful and the owner approved it.

## Test

For every piece of text on a screen, ask: if I delete this, does the user lose anything they need? If not, delete it.

Then read the screen with only headings, labels and buttons visible. If it still makes sense, the design is doing its job.
