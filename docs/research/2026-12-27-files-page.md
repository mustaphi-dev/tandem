# Files page

Checked on 2026-12-27 through web search summaries of help pages and forum posts. The signed-in screens were not opened, so layout notes come from the help text.

## What we are designing

One page with every file a person uploaded, where they can find, open and delete files.

## Comparison set (and why each)

- **ChatGPT Library:** the closest product. [Help page](https://help.openai.com/en/articles/20001052-using-library-to-manage-files-in-chatgpt).
- **Slack file browser:** files sent inside conversations. [Help page](https://slack.com/help/articles/218159688-Delete-files-from-Slack).
- **Zulip and Open WebUI:** both have a page for uploaded files ([Zulip](https://zulip.com/help/manage-your-uploaded-files), [Open WebUI](https://docs.openwebui.com/features/chat-conversations/data-controls/files.md)). Found in search, not read closely.
- Claude, Gemini, Grok and Perplexity: no help page found in this search. Unknown.

## Patterns everyone uses

- A Library entry in the left sidebar, search by name, filters by type.
- Delete asks for confirmation.
- Slack: people delete what they uploaded; owners can delete more.

## Common complaints

- Delete does nothing, or the file comes back: [1](https://community.openai.com/t/uploaded-files-cannot-be-deleted-deletion-confirmation-has-no-effect/1383022), [2](https://community.openai.com/t/gpt-spaces-library-failed-to-delete-item/1421186), [3](https://community.openai.com/t/persistent-library-deletion-failure-files-reappear-after-deletion/1427513).
- No way to delete several at once: [4](https://community.openai.com/t/library-needs-multi-select-bulk-delete-for-files-and-images/1384270), [5](https://community.openai.com/t/request-for-file-deletion-feature-in-chatgpt-library/1238113).
- Files stay after their chat is deleted: [6](https://community.openai.com/t/feature-request-filter-and-bulk-clean-library-files-with-no-remaining-chat-references/1403066).

Six complaints, not the ten the skill asks for.

## What we will do

- Copy: sidebar entry, search, type filter, confirmation.
- Do better: select several and delete them together; a delete that is final and removes the file from chats too; files go with their session.
- Leave out: folders, upload from this page, storage totals. Nobody asked, and there is no storage limit.
