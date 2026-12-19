<div align="center">

<img src="icons/icon-128.png" width="76" height="76" alt="Discord Web Cleaner icon">

# Discord Web Cleaner

**Search, filter, back up, and delete your own Discord server channel messages — no token required.**

<p>
  <a href="https://github.com/petameki/DiscordWebCleaner/releases/latest"><img src="https://img.shields.io/github/v/release/petameki/DiscordWebCleaner?style=flat-square&color=6555e6" alt="Latest Release"></a>
  <a href="https://github.com/petameki/DiscordWebCleaner/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/petameki/DiscordWebCleaner/test.yml?branch=main&style=flat-square&label=tests" alt="Tests"></a>
  <img src="https://img.shields.io/badge/Chrome%20%7C%20Edge-Manifest%20V3-4c8bf5?style=flat-square" alt="Chrome and Edge Manifest V3">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-555?style=flat-square" alt="MIT License"></a>
</p>

<p>
  <a href="./README.md">한국어</a> · <strong>English</strong> · <a href="https://github.com/petameki/DiscordWebCleaner/releases/latest">Download Latest</a> · <a href="./사용법.txt">Detailed Guide (KR)</a>
</p>

</div>

<br>

| Results & Selection | Delete Confirmation | Progress & Stop |
| :---: | :---: | :---: |
| <img src="docs/screenshot-results.png" width="270" alt="Results and selection panel"> | <img src="docs/screenshot-confirm.png" width="270" alt="Delete confirmation panel"> | <img src="docs/screenshot-progress.png" width="270" alt="Delete progress panel"> |

<p align="center"><sub>Captured from the extension UI with dummy data (UI is currently in Korean).</sub></p>

## Features

- **No Token Required** — Runs strictly inside your logged-in `discord.com` web session and sends zero data to external servers.
- **Preview & Filter** — Loads your messages and replies from the current channel, then filters locally by keyword, exclusions, date range, max length, and message type.
- **Bulk Select & Local Backup** — Supports **Shift + Click** range select and cross-page **Select All**, with `HTML`, `JSON`, `TXT`, and `CSV` export before deletion.
- **Safe Deletion & Rate-Limit Control** — Re-verifies account, channel, and message IDs before deleting, supports configurable intervals and automatic 429 cooldowns, and lets you stop at any time.

## Installation & Usage

Supports server channels at `https://discord.com/channels/...` in Chrome and Edge only. *(DMs, desktop app, and `ptb` / `canary` domains are not supported.)*

### Installation

1. Download the latest `DiscordWebCleaner-v*.zip` from [Releases](https://github.com/petameki/DiscordWebCleaner/releases/latest) and extract it.
2. Open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`. *(When updating in the same folder, click reload on the extension card.)*
3. Refresh any already-open Discord web tabs.

### Usage

1. Open a `discord.com` server channel and click the extension icon → **현재 채널에서 열기** (Open in current channel) → **내 메시지 불러오기** (Load my messages).
2. Narrow down results with search or filters, select messages with checkboxes, and export a **backup** first if needed.
3. Click **선택한 메시지 삭제** (Delete selected) → **삭제 시작** (Start delete). *(Recommended intervals: 3s search · 2s delete)*

For detailed filter rules, backup formats, and edge cases, see [사용법.txt](./사용법.txt) (Korean).

## Disclaimer

> [!WARNING]
> - This is an **unofficial tool** and is not affiliated with or endorsed by Discord Inc.
> - Automating a regular user account violates Discord's policies and may lead to account termination. ([Discord Support Article](https://support.discord.com/hc/en-us/articles/115002192352)) Use at your own risk.
> - **Deleted messages cannot be recovered.** Back up anything you want to keep and verify it first — for attachments, only filenames are saved (not the files themselves).
> - Because this extension relies on Discord's internal web code, site updates may change or break its behavior.

## Privacy & Permissions

| Permission | Purpose |
| :--- | :--- |
| `activeTab` | Access the active Discord tab invoked by the user |
| `scripting` | Inject the panel UI and request script |
| `storage` | Store only the two interval settings (`searchSpacing`, `spacing`) locally |

- Never saves search queries, message content, or selections in extension storage, and clears loaded data when closing the panel or switching channels.
- Downloaded backups (`discord-backup-*`) are plain text — keep them out of shared folders or public repos, and avoid attaching message contents or account/channel/server IDs when reporting issues.

<br>

<details>
<summary><strong>Developer Guide (Project Structure & Testing)</strong></summary>

Zero external dependencies — runs directly with Node.js's built-in test runner (CI: Node 22).

```bash
node --test tests/core.test.cjs tests/worker.test.cjs tests/client.test.cjs

for file in cleaner-core.js discord-client.js indexed-panel.js panel-view.js popup.js worker.js; do
  node --check "$file"
done
```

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

</details>

## License

[MIT License](./LICENSE) © 2026 petameki
