<p align="center">
  <picture>
    <source media="(max-width: 640px)" srcset="docs/assets/hero-en-compact.svg">
    <img src="docs/assets/hero-en.svg" alt="dsh-sidenote: Follow the tangent. Keep the thread. Annotations, side chats, and answers to bring back." width="100%">
  </picture>
</p>

<p align="center">
  Side chats and selection annotations for <b>DeepSeek Harness</b>.<br>
  Explore a question beside your conversation. Bring the answer back to the task at hand.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#see-it-in-action">Demo</a> ·
  <a href="docs/usage_EN.md">User guide</a> ·
  <a href="README.md">中文</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-sidenote"><img src="https://img.shields.io/npm/v/dsh-sidenote?color=3B5BFD&amp;label=npm" alt="npm version"></a>
  <a href="https://github.com/g-yixuan/dsh-sidenote/actions/workflows/ci.yml"><img src="https://github.com/g-yixuan/dsh-sidenote/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-60708E" alt="MIT license"></a>
</p>

![Selected text offers Add to conversation or Ask in side chat, alongside a side-chat answer, pending annotation and handback chips, and context bubbles in sent messages](docs/assets/workflow-en.jpg)

<p align="center"><sub>dsh-sidenote 0.7.6 · DSH 0.2.1-rc.2 · DeepSeek V4.1 Flash · Recorded live</sub></p>

> **This repository is a fork of [`g-yixuan/dsh-sidenote`](https://github.com/g-yixuan/dsh-sidenote).** It contains the full upstream 0.8.13 source and features, plus the "side chat done dot": when a side chat finishes normally and is still unread, a matching green dot appears at the right end of the source session row and next to the header's **Side** button. Click either dot to open that side chat and mark it read. Do not install upstream `dsh-sidenote` alongside this fork — they are two copies of the same plugin.

## Install

This repository is the complete plugin; it does not require a separate upstream `dsh-sidenote` installation. Clone it to a stable directory, then add that directory in **Plugins** → **Add plugin**:

```powershell
git clone https://github.com/jusway/dsh-sidenote-done.git "$env:USERPROFILE\dsh-plugins\dsh-sidenote-done"
```

If the plugin page still lists upstream `dsh-sidenote` or the older companion plugin "Side chat done dot" (`@local/dsh-sidenote-done`), remove or disable them before enabling this fork.

Open DSH Web and click **Side** in the session header, or select a passage in a reply. You can also open a side chat with `/side` and switch focus between main and side inputs with `Alt+S`.

Install on **DSH 0.3.x**, including alpha, beta, RC and stable builds. Requires Node.js `^24.22.3 || >=26.13.1`. Full Web validation targets 0.3.0-rc.1. Version 0.3.0-alpha.1 passed basic checks. Pin `dsh-sidenote@0.8.12` on 0.2.2 and `0.8.2` on 0.2.1. See the [compatibility policy](docs/compatibility_EN.md).

The source build also targets the exact `0.2.3-alpha.4` core in DSH NEXT 2.0.26-next. The published 0.8.13 package does not include this change.

The fork's completion-dot flow is additionally validated on **DSH 0.3.0-rc.4** by a real-host automated test (`tests/e2e/completion-dot.e2e.ts`).

## One task. Room to explore.

### Follow a question on the side

Clarify a detail during a design review or explore an implementation while reading code. Open a side chat from the current conversation. **The fork preserves the full history**, so you can pick up without explaining the context again.

### Put your feedback on the passage

Select part of a reply in the main conversation or a side chat, then add a question or comment. **The original passage and your note stay together.** Collect several notes, preview or remove them before sending, and keep writing in the composer.

For example, select the suggestion to show “No notes found” and ask for ready-to-use empty-state copy.

### Bring useful answers back

Click the **Bring back to main conversation** icon on the right of a side reply’s action row to bring back both **the question and its answer**. They appear above the main composer and travel with your next message. You can also send back the whole conversation or save a side chat as a regular session.

Single and full reflows include each question’s selected text, notes and document excerpts, even when the message has no other text. The question omits the main conversation progress snapshot and earlier reflows.

Copy the session ID from the side-chat toolbar to reference that side chat with native `@` mentions in other conversations.

### A finished side chat leaves a clickable green dot

When a side chat finishes normally and its result has not been acknowledged yet:

- a 6px green dot appears at the **right end** of its source session's row (after the time label), matching the host's native completion dot;
- at the same moment, the same dot appears next to the **Side** entry in the header; the two always agree.

**Each side chat is acknowledged on its own:** once the right sidebar is expanded and a side chat is actually shown in it (the selected tab; every visible pane in a split layout counts), that side chat is considered seen and becomes read immediately — no dot click needed. A tab sitting in the background, or a collapsed sidebar, does not count. The dot stays lit while any unread finished side chat remains; **it disappears only after every side chat has been read**. With two unread chats, reading #1 keeps the dot; reading #2 as well clears it at once.

Clicking either dot also opens (or reopens) the most recently finished unread side chat and marks it read. If another unread chat remains, the dot stays; it clears only when all are read. A side chat that finishes while it is on screen is considered read immediately and leaves no dot. Only a normal completion lights: failed, cancelled, or archived side chats stay quiet. The dot at the row's **left** end belongs to DSH's own main-conversation unread state and is not touched here.

On a hover-capable device, DSH replaces the row's resting trailing time/dot with the row's action buttons while the row is hovered. The same dot appears in that hover action strip (after the `…` button) and remains clickable. Touch devices have no hover state, so the trailing dot can be tapped directly.

## See it in action

**Select a passage → explore it with context → bring the answer back.**

![Live Flash demo: select and annotate, preview and edit on hover, ask in a side chat, return the answer, and inspect context in the sent message](docs/assets/demo-en.gif)

[Watch the full-resolution MP4](docs/assets/demo-en.mp4) · [View the still screenshot](docs/assets/workflow-en.jpg)

<sub>Recorded on 2026-10-29 with dsh-sidenote 0.7.6 / DSH 0.2.1-rc.2. This English-language note-search design example uses real responses from the official DeepSeek V4.1 Flash API. The approximately 38-second recording shows the real interactions and complete model responses. <a href="docs/assets/README.md">About the media</a></sub>

## Details that keep work moving

| What matters | How Sidenote handles it |
|---|---|
| Explore several questions | Keep independent side-chat tabs in the right sidebar, switch freely, and reopen closed conversations. |
| Earlier context | Side chats inherit the full history, collapsed until you need it. |
| Side-chat input costs | A plain first question inherits the latest original mainline history where possible, preserving reusable cache prefixes; later questions keep that frozen context. |
| A familiar chat experience | The composer and messages match the native experience, with images, tool cards, and in-panel approvals. |
| Several pieces of feedback | Send annotations together, or preview and remove them individually. |
| A failed send | Annotations and draft text stay available for retry. |
| Picking up after a reload | Side-chat messages and the inherited-context section persist. If the sidebar is not restored, reopen through `/side`. |
| Keeping the session list focused | Side chats stay out of the list and search until saved as regular sessions. |
| A conversation worth keeping | Save it as a regular session and continue later. |
| A finished side chat you missed | A green dot appears at the source row's right end and next to the header's **Side** entry; showing that chat in the expanded sidebar or clicking the dot marks it read, and the dot clears once all are read. |

Before the first send, newly recorded mainline messages are inherited in their native form, with unfinished output added as a progress snapshot. Drafts with attachments, native references, annotations or handbacks, and side chats with their own commands or content, keep their original session and snapshot path to preserve content and settings. Actual cache hits depend on the model service; new questions, uncached output, model changes and compaction can still cause misses.

If the mainline changes its access permissions or approval policy after a side chat opens, the side chat keeps its original session and permissions and uses the progress snapshot. Changes to the side chat's own model, permissions or content during send preparation preserve the draft and prompt a retry.

If the side chat closes during first-send preparation or the session handoff cannot be saved, submission stops and the original draft is retained. Closing the panel does not retract a message already submitted. Failed candidates that were never handed over and have no independent work are archived where possible and released; history files and previously displayed side chats are kept. First-send preparation can add latency, and cache hits do not reduce context-window usage.

Select excerpts from official sidebar previews of Markdown, plain text/code, selectable-text PDFs, and Word/PowerPoint files. They accumulate as **Document quotes** in the main conversation and travel with the next message, retaining file sources and PDF page numbers without markers in the document. Browser pages and scanned documents are not supported yet.

With a side chat open, the document selection toolbar also shows its destination title. Choose it to add the excerpt to that side chat while keeping the current draft. Reselect the excerpt if the destination changes. Workspace files retain their relative paths. Absolute paths outside the workspace are reduced to the file name.

Document quotes, chat annotations, and side-chat reflows share one reference block in the same message, preserving full content and distinguishing file sources, the main conversation, and side discussions. PDF/Office page numbers refer to the official preview; older messages remain readable.

See the [user guide](docs/usage_EN.md) for controls, recovery behavior, and selection boundaries.

## Compatibility and help

Installation and verification are tracked separately. CI checks the pinned core and both ends of the verified range and probes new hosts regularly. See the [compatibility policy](docs/compatibility_EN.md).

Sidenote keeps its selection, side chat and reflow controls. It loads the official side chat service and takes over the matching UI while active. Disabling Sidenote restores any previously enabled official side chat UI and preserves the profile settings.

[Report a problem or suggest an improvement](https://github.com/g-yixuan/dsh-sidenote/issues/new/choose), including your DSH and plugin versions, reproduction steps, or a screenshot.

## Help shape Sidenote

Feedback, reproductions, documentation, and code contributions are welcome in English or Chinese. See the [contributing guide](CONTRIBUTING_EN.md) for the development setup, commands, and required checks.

[Repository maintenance](docs/maintaining_EN.md) · [Release guide](docs/releasing_EN.md) · [MIT License](LICENSE)
