# Shared context: what comparable tools do

## What we are designing
The place where someone tells every model in a session what to know, for any kind of session.

## Comparison set (and why each)
- **Claude Projects**: the owner's reference for quality.
- **ChatGPT Projects**: the most widely known version of the same idea.
- **NotebookLM (now Gemini Notebook)**: sources and notes sit beside a chat.

Read through search results of their help pages on 2026-12-26, not in the products. No screens were captured, and Mobbin and app store reviews were not used. This is fewer products and fewer complaints than the `ui-research` skill asks for.

## Patterns everyone uses
- One free text for instructions, plus files. No separate fields for audience, constraints or output. [Claude](https://support.claude.com/en/articles/9519177-how-can-i-create-and-manage-projects), [ChatGPT](https://help.openai.com/en/articles/10169521-projects-in-chatgpt)
- NotebookLM keeps sources in a panel next to the chat, and lets people type a goal, voice or role for it. [Sources](https://support.google.com/notebooklm/answer/16206563?hl=en), [custom goals](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-custom-personas-engine-upgrade/)

## Common complaints
- Project instructions are ignored, so people paste them into the chat again. [1](https://community.openai.com/t/projects-are-great-but-instructions-get-ignored/1112339), [2](https://community.openai.com/t/chatgpt4o-ignoring-prompts-in-instructions-box/1110078)
- Files are only partly read. [3](https://community.openai.com/t/using-project-files-in-chatgpt5-is-very-broke/1339143)

## What we will do
- Copy: one free note, then files, in a panel beside the chat.
- Improve: each model can have its own role, typed freely or picked from a list.
- Avoid: required fields, and wording that assumes a product.

## Open questions for the owner
- Tandem also reads only part of long files (24,000 characters per request). Raising that for included models was put off on 2026-12-26.
