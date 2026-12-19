# Discord Web Cleaner

[한국어](./README.md) | **English**

<p align="left">
  <img src="icons/icon-128.png" width="72" height="72" alt="Discord Web Cleaner icon">
</p>

A Chrome / Edge browser extension (Manifest V3) to search, filter, back up, and delete **your own messages** in Discord web server channels.

> **Note:** The extension UI and `사용법.txt` are currently in Korean.

> **Notes**
> - This is an **unofficial tool** and is not affiliated with or endorsed by Discord Inc.
> - Automating a normal user account violates Discord's policies and may result in account termination. ([Discord Support Article](https://support.discord.com/hc/en-us/articles/115002192352)) You use this tool at your own risk.
> - Deleted messages cannot be recovered. Back up anything you want to keep and verify the saved file first.
> - Because this extension relies on Discord's internal web code, site updates may break or change its behavior.
> - Earlier versions were used to delete large numbers of messages in real server channels; the `3.2.0` changes have been verified with mocked response tests.

---

## Supported Scope

- **Supported**: Server channels at `https://discord.com/channels/...` (Chrome, Edge)
- **Not supported**: DMs, the desktop app, and other domains such as `ptb.discord.com` or `canary.discord.com`

---

## Screenshots

Captured directly from the extension UI using dummy data (UI text is in Korean).

| Results & Selection | Delete Confirmation | Progress & Stop |
| :---: | :---: | :---: |
| <img src="docs/screenshot-results.png" width="265" alt="Results and selection panel"> | <img src="docs/screenshot-confirm.png" width="265" alt="Delete confirmation panel"> | <img src="docs/screenshot-progress.png" width="265" alt="Delete progress panel"> |

---

## Installation & Usage

### Installation
1. Download the latest `DiscordWebCleaner-v*.zip` from [Releases](https://github.com/petameki/DiscordWebCleaner/releases/latest) and extract it.
   - Developers can also use `git clone`.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
3. Enable **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`.
   - If updating from the same folder, click the reload button on the extension card.
4. Confirm version `3.2.0` is shown and refresh any open Discord web tabs.

### Usage
1. Open a server channel on `discord.com`, click the extension icon, and open the panel.
2. Click **내 메시지 불러오기** (Load my messages) to fetch your messages in the current channel. Nothing is deleted during this step.
3. Narrow down the results with search, type tabs, or filters, then select messages with checkboxes (**Shift + Click** range select and **Select All** across all pages are supported).
4. Optionally export a **backup** first, then click **선택한 메시지 삭제** (Delete selected) → **삭제 시작** (Start delete).
   - You can press **Stop** at any time, and adjust search/delete intervals in the top-right settings (recommended: **3s search · 2s delete**).

For a detailed Korean guide, see [사용법.txt](./사용법.txt).

---

## Features

- **Search & Filter**: Fetches standard messages (`type: 0`) and replies (`type: 19`), then supports keyword search across text and attachment filenames (case-insensitive, Unicode `NFC` normalized), comma-separated exclusions, inclusive local date range, max length (Unicode code points), type tabs (All / Text / Image / Video / Attachment / Link / Reply / Pinned), and newest/oldest sorting.
  - Filters apply locally to loaded results and do not reduce Discord search requests.
- **Backup**: `HTML` (offline viewing with CSP), `JSON`, `TXT`, and `CSV` (UTF-8 BOM, spreadsheet formula-injection protection, and text-quoted snowflakes). Timestamps are UTC; **only attachment filenames are saved** (cannot restore messages).
- **Deletion & Safety**:
  - Validates account, channel, and message IDs across all three layers (`indexed-panel.js`, `worker.js`, `discord-client.js`).
  - **Stops immediately without retrying** on ambiguous responses (anything other than HTTP `204` deleted or `404` code `10008` already deleted — such as `0`, `200`, `408`, or `5xx`).
  - On rate limits (`429`), waits at least the server-requested delay (or 60s if unspecified) and automatically resumes without exponential doubling or changing your chosen spacing.
  - Stopping during a search or pre-delete identity check halts immediately (keeping your selection intact if stopped during the identity check). An already-submitted `DELETE` waits for its actual HTTP response before halting.
  - Configurable intervals (`1–30s` for search, adjustable while scanning; `2–10s` for delete) and temporary `autoDiscardable` protection while a job runs.
  - Closing the panel or switching channels clears the in-memory list and selection.

---

## Privacy & Permissions

| Permission | Purpose |
| --- | --- |
| `activeTab` | Access the active Discord tab invoked by the user |
| `scripting` | Inject the panel UI and request script |
| `storage` | Persist only the two interval settings (`searchSpacing`, `spacing`) in local browser storage |

- Does not extract, prompt for, or store your user token; runs within your existing logged-in `discord.com` web session.
- Does not store search queries, message content, or selections in extension storage, and sends no data to external servers.
- Downloaded backup files (`discord-backup-*`) are saved locally in plain text. Avoid placing them in shared folders or public repositories.

---

## Project Structure

```text
manifest.json          Extension manifest (MV3), permissions, and icons
popup.html / popup.js  Popup UI, channel check, and panel injection
indexed-panel.js       Panel state, filtering, selection, backup, and delete flow (closed Shadow DOM)
panel-view.js          Panel HTML/CSS template
cleaner-core.js        Pure helpers for dates, filtering, and backup formatting
worker.js              Job orchestration, cross-tab 429 cooldown, delete lock, keepalive
discord-client.js      MAIN-world Discord module discovery and request execution
icons/                 Extension icons (16 / 32 / 48 / 128px)
docs/                  UI screenshots
tests/                 Unit tests using Node.js built-in test runner
사용법.txt              Detailed Korean usage guide
```

---

## Testing

Zero external dependencies — runs directly with Node.js (and automatically in GitHub Actions on Node 22):

```bash
node --test tests/core.test.cjs tests/worker.test.cjs tests/client.test.cjs
```

Syntax check:

```bash
for file in cleaner-core.js discord-client.js indexed-panel.js panel-view.js popup.js worker.js; do
  node --check "$file"
done
```

---

## Reporting Issues

For your privacy, please do **not** attach backup files (`discord-backup-*`), real message contents, or screenshots containing account, channel, or server IDs.

## License

[MIT License](./LICENSE) © 2026 petameki
