# Changelog

## [0.5.0]

- The server reads the conversation and sends the page one row per message of yours, not the whole conversation
  (on a long session, tens of kilobytes instead of megabytes). All lines, with their turn numbers, show at once, and
  only what changed is sent after that. The plugin now has a part on the server.
- The floating message has the first 300 characters of the message and of the reply.
- The rows are published as `session.outline.turns`, version 1 (`contract.ts`).

## [0.4.0]

- With a `session.tree` that shares where the session forks (`session.tree.forks-at`), the line of a turn with a
  fork is orange.

## [0.3.1]

- Fixed: in a narrow window, at some heights of the message box, the lines and the box flickered. The lines no
  longer take room from the chat.
- Fixed: the floating message stays between the chat's header and the message box, also with a phone's keyboard open.
- Fixed: on a phone with the keyboard open, the first tap showed the message for only a moment.

## [0.3.0]

- A violet dot on the turns that have a label of `session.tree`, with the labels in the floating message.
- Fainter dots, which move with the wave of the lines.
- A sidebar or a dialog over the chat covers the lines: they take no taps.
- On a narrow screen the chat leaves room for the lines and dots.

## [0.2.0]

- A turn in which the agent asked something has a dot beside its line: orange while it waits for your answer,
  green once answered. The floating message says what was asked. It works with every request of Pi Roam (a
  question, a form of a plugin, an approval).

## [0.1.0]

First version of `session.outline`, from the Conversation Navigator of
[jerrywu001/pi-roam-plugins](https://github.com/jerrywu001/pi-roam-plugins) 0.1.0.

- Only the outline lines and their preview.
- Lines at the top right, in the link blue of Pi Roam, over the full height. The chat does not move.
- On a phone, the first tap shows the message and the second goes to it.
- Older messages load 1.5 seconds after the session opens.
- Removed: search, bookmarks, prompt history, composer shortcuts, image thumbnails, backgrounds, settings,
  the page-reload button and the added content security policy sources.
