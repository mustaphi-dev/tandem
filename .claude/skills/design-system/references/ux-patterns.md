# UX patterns

Where these come from: the GOV.UK Design System (tested with millions of users), Nielsen Norman Group's usability heuristics, Apple's Human Interface Guidelines, Material Design, and patterns that are common across large products. Unless marked verified, treat items as strong conventions and check the linked source for detail.

Good places to look up a pattern before inventing one:

- GOV.UK Design System: design-system.service.gov.uk (forms, errors, questions, accessibility)
- Nielsen Norman Group: nngroup.com (research on usability)
- Apple HIG: developer.apple.com/design/human-interface-guidelines
- Material Design 3: m3.material.io
- WAI-ARIA Authoring Practices: w3.org/WAI/ARIA/apg (keyboard and screen reader behaviour for menus, tabs, dialogs, comboboxes)

## Principles

1. **Use what people already know.** Users spend most of their time on other sites, so they expect yours to work the same way. Put things where people look for them: logo top-left goes home, account top-right, search near the top.
2. **One main action per screen.** One primary button. Everything else is secondary or a link.
3. **Show the state of the system.** After every action the user sees something change: loading, success, error.
4. **Let people undo.** Prefer undo over "Are you sure?". Confirm only actions that cannot be undone, and name the thing being destroyed in the button ("Delete project 'Acme'").
5. **Prevent errors before reporting them.** Good defaults, constraints on inputs, clear formats.
6. **Recognition over recall.** Show options. Do not make people remember codes or steps.

## Forms

- Labels above inputs, always visible. Placeholder text is not a label.
- Ask only for what you need. Every field costs completions. (Also a UK and EU data minimisation duty.)
- One column. Group related fields with headings.
- Mark optional fields "(optional)" instead of marking every required field.
- Use the right input type and `autocomplete` attribute (`email`, `tel`, `postal-code`, `current-password`, `one-time-code`) so browsers and password managers can fill them.
- Validate when the user leaves a field or submits, not on every keystroke.
- Do not disable the submit button to signal errors. Let them submit, then show what is wrong.
- Errors: show a summary at the top linking to each field, and a message next to each field. Say what is wrong and how to fix it: "Enter a date in the past", not "Invalid input". (GOV.UK pattern.)
- Keep what the user typed when there is an error. Never clear a form on failure.
- For long or complex forms, use one question or topic per page with a progress indicator. (GOV.UK pattern.)

## Navigation

- Up to about 7 top-level items. More than that needs grouping.
- Highlight the current page.
- Breadcrumbs for deep hierarchies.
- A command palette (Cmd/Ctrl+K) for apps with many actions. Keep the visible navigation too.
- Keyboard: Tab order follows visual order. Escape closes overlays. Enter submits forms.

## Empty, loading and error states

Every list, table, dashboard and search must have all of these:

- **Empty:** say why it is empty and give the next step ("No invoices yet. Create your first invoice."). One button.
- **No results:** echo the search, suggest how to widen it, offer to clear filters.
- **Loading:** skeletons shaped like the content. Do not move the layout when content arrives.
- **Error:** say what failed in plain words, keep what the user did, offer retry. Give a reference ID for support.
- **Partial:** if some data loaded and some did not, show what you have and mark what failed.
- **Offline:** say so, and queue or block actions clearly.

## Feedback messages

- Success after a small action: a short toast, auto-dismissed, with undo when possible.
- Errors that need action: inline, next to where the problem is, not in a toast that disappears.
- Never show raw error codes or stack traces to users.
- Toasts must be readable by screen readers (`role="status"` or `aria-live="polite"`).

## Tables and lists

- Left-align text, right-align numbers, align headers with their data.
- Sticky header for long tables.
- Sorting shows direction. Filters show what is active and how to clear them.
- Bulk actions appear only after selection.
- On mobile, turn wide tables into stacked cards or allow horizontal scroll inside the table only.

## Dialogs

- Use them for short, focused tasks. Use a page for anything longer.
- Trap focus inside while open. Return focus to the trigger on close. Close with Escape.
- Title says what the dialog is for. Buttons say what they do ("Save changes", not "OK").

## Onboarding

- Let people do the main thing as early as possible. Ask for setup details when they are needed, not all up front.
- Show sample data or a template instead of a blank screen when that helps people understand the product.
- Do not use a long product tour. Use short hints at the moment they apply.

## Trust

- Show prices with all unavoidable fees. Show the renewal date and how to cancel before checkout.
- Say what happens with the user's data in plain words next to where you collect it.
- No dark patterns: no pre-ticked boxes, no "confirm shaming" copy, no hidden cancel links. These are also illegal in the UK and EU (see the compliance skills).
