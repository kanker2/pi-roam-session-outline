# Outline rail

A Pi Roam plugin (`session.outline`). It puts one short line at the right edge of the chat for each message of yours, so that you can read any of them and go back to it.

This is a reduced version of the Conversation Navigator of [jerrywu001/pi-roam-plugins](https://github.com/jerrywu001/pi-roam-plugins) (`packages/conversation-nav`), by Wuchao. Thank you.

| Desktop | Phone |
|---|---|
| ![Desktop: the lines and the message of a line](assets/desktop.png) | ![Phone: the lines and the message after the first tap](assets/phone.png) |

## What it does

- One line for each message of yours, at the top right of the chat. The line of the message on screen is brighter.
- Mouse: hover a line to read the message and the start of the reply. Click to go to it.
- Phone: the first tap shows the message. A second tap, on the line or on the message shown, goes to it.
- A turn in which the agent asked you something has a dot: orange while it waits for your answer, green once answered. The floating message says what was asked, and the answer when it is a single choice or text. This works with every Pi Roam request, such as a question, a form of a plugin or an approval.
- With the plugin `session.tree` (a version that shares its labels, `session.tree.labels`), a turn with a label has a violet dot, and the floating message shows the labels. It is optional.
- With the plugin `session.tree` (a version that shares its forks, `session.tree.forks-at`), the line of a turn after which the session continues by more than one path is orange. It is optional.
- The lines use the full height of the chat. When they do not fit, scroll them with the wheel or drag them.
- On a wide screen the chat does not move. On a narrow screen (up to 640 px) the chat is a little narrower on the right, so that the lines and dots do not cover the text.

## What changed from the original

- Kept: the outline lines and their preview.
- Changed: position (top right), colour (the link blue of Pi Roam), height (all of the chat), and the two taps on a phone.
- Removed: search, bookmarks, prompt history, composer shortcuts, image thumbnails, backgrounds, settings, the page-reload button and the added content security policy sources.

## Install

You need Pi Roam 1.10.0 or later.

```sh
pi-roam plugin install git:github.com/kanker2/pi-roam-session-outline
```

Then reload the page. If you have `wuchao.conversation-nav`, remove it first, or you see two sets of lines.

## Limits

- The floating message has the first 300 characters of the message and of the reply.
- Dots show only requests of the main conversation, not of subagents. For a form with several questions, the message shows the questions but not your answers.
- Pi Roam has no plugin slot beside the chat, so the plugin finds the chat by the marks in the page. A Pi Roam update can break this.

## Permissions and privacy

The plugin has a part on your server and a part in the page. The server part reads the conversation that you have open and sends the page one row for each message of yours: the message and the reply (the first 300 characters of each), the time, and the ids of the turn's entries and requests. Only people who may read the session get the rows. It stores nothing and it sends nothing to other services.

Other plugins can read the same rows through `session.outline.turns` (version 1, `contract.ts`).

## Development

```sh
npm install
npm run check
npm test
CHROMIUM_BIN=/usr/bin/chromium PI_ROAM_BROWSER_TESTS=1 npm test
```

## License

[MIT](LICENSE). Copyright (c) 2026 Wuchao (jerrywu001) and kanker2.
