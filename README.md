# <img src="assets/icon.png" width="40" alt=""> PromptAcorn

**You remember “don’t guess the owner.” Where did you save that prompt?**

For writers, developers and researchers who lose good prompts in old chats. Press **Ctrl + Alt + Space** from any app to jot down half a thought or [save a prompt Codex just completed](#save-a-codex-completion-for-later). Even after a rewrite, your first words still find the version you kept.

**[Download Windows x64 EXE · v1.0.2](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64-fast.exe)** · [EXE SHA-256](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64-fast.exe.sha256) · [Portable ZIP](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64.zip) · [ZIP SHA-256](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/SHA256SUMS.txt)

[Install with one prompt](#install-with-one-prompt) · [26-second silent demo (v1.0.2)](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-demo.mp4) · **English** · [简体中文](README.zh-CN.md)

![privacy](https://img.shields.io/badge/privacy-local--first-007f72?style=flat-square) ![platform](https://img.shields.io/badge/platform-Windows%20x64%20%7C%20SQLite-3265bc?style=flat-square) [![release](https://img.shields.io/badge/release-v1.0.2-2b7a4b?style=flat-square)](https://github.com/wind127/prompt-acorn/releases/tag/v1.0.2) [![license](https://img.shields.io/badge/license-MIT-536579?style=flat-square)](LICENSE)

[Verify the single EXE](INSTALL.md#run-the-single-exe), then double-click it. It unpacks automatically in a temporary folder. No installation or administrator access required. To upgrade, quit the old copy from the tray first.

<a href="https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-demo.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/settings.png">
    <img src="docs/media/demo.gif" width="1008" alt="Watch the demo. Set the shortcut to Ctrl + Alt + K, choose qwen3:8b in Ollama and turn a meeting prompt into a reusable template.">
  </picture>
</a>

In [Settings](docs/media/settings.png), pick a shortcut and select Ollama. PromptAcorn fills in the address. Click **Load models**, choose a model and save. Then use **Quick capture** to save a prompt you can reuse at your next meeting.

*Click the GIF for the v1.0.2 video. This scripted demo uses fictional notes, a simulated model list and simulated replies. [See the real model evaluation](docs/ai.md).*

## Install with one prompt

For a ZIP installation, paste this into a local AI assistant that can run commands on your Windows PC.

```text
Install and open PromptAcorn using https://github.com/wind127/prompt-acorn/blob/main/INSTALL.md and keep my data.
```

Both builds are unsigned and share the same local library. [Install the ZIP manually or offline](INSTALL.md#manual-or-offline-install). No account, developer tools or API key required to start.

## Save a Codex completion for later

While you’re tracking down an export bug, Codex completes a prompt you’d like to send after the fix.

> Add export tests for empty tables, Chinese filenames and duplicate filenames.

<a href="docs/media/codex.gif">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/codex.png">
    <img src="docs/media/codex.gif" width="1008" alt="Cut the completed prompt from Codex, paste it into Quick capture, save it to Inbox, then search for Chinese filenames and paste the prompt back into Codex.">
  </picture>
</a>

*This 16-second GIF pairs an illustrated Codex input with real PromptAcorn v1.0.2 screens. It shows the default Quick capture shortcut. If you changed it in Settings, use your own shortcut.*

1. **Cut the prompt.** Accept the completion, then press `Ctrl + A` in the Codex input box to select the full prompt and `Ctrl + X` to cut it.
2. **Save it to Inbox.** With PromptAcorn running, press `Ctrl + Alt + Space` to open **Quick capture**, `Ctrl + V` to paste and `Ctrl + Enter` to save.
3. **Pick it up after the fix.** Open **Inbox** in PromptAcorn, press `Ctrl + K` and search for `Chinese filenames`. Select the result, click **Copy prompt** and paste it back into Codex.

## A second meeting, a week later

1. **Capture.** With PromptAcorn running, press `Ctrl + Alt + Space`. Write “Turn meeting notes into tasks. Don’t guess the owner.” Press `Ctrl + Enter` to save to Inbox. There is no title or folder to fill in.
2. **Refine.** Select **Refine**. Highlight “Don’t guess the owner.” on the left and lock it. Type a new version yourself or ask AI to turn the notes into `{{meeting notes}}`. Compare both results on the same example before choosing a version.
3. **Find it again.** Press `Ctrl + K` and search for `into tasks`. Even if you renamed the prompt and changed that phrase to “action list”, the original still matches. Fill the variable with this week's notes and select **Copy prompt**. The saved template stays clean.

[![The original wording alongside its revised template and a field for fresh meeting notes.](docs/media/library.png)](docs/media/library.png)

Use the pencil to change the title, group and tags. A blank group returns an item to Inbox. Star your regulars and open the clock icon to restore an older version. Restoring keeps the version you just left.

## Optional AI

In **Settings**, pick a global shortcut or choose **Custom** to build your own. Leave **AI service** set to **Off** to capture and search prompts offline.

To use AI, choose a service. PromptAcorn fills in the address for each preset.

- **On this PC.** Start Ollama or LM Studio, click **Load models** and choose an installed chat model.
- **Cloud.** Select OpenAI, DeepSeek or Qwen (Beijing), paste your API key and keep the suggested model or choose another.
- **Custom.** Enter an OpenAI-compatible Chat Completions base URL. Remote addresses require HTTPS. If the service cannot list models, enter the model name manually.

Click **Save settings** to apply your changes. Opening settings makes no network requests. **Load models** queries the selected service without sending prompts. Changing the address prevents the previous key from being used at the new address.

**Generate** sends the current text, locked phrase and editing goal. **Run both** sends the two prompts with their sample inputs in separate requests. Review the previews first. Your provider may charge for use. AI suggestions are experimental. Check names, quantities and exceptions before accepting an edit.

[![Lock the words you want to keep and review a suggestion beside the current prompt.](docs/media/studio.png)](docs/media/studio.png)

## Your library stays on this PC

- Capture, edit, search, version history and copy work offline. The app never watches the clipboard. Closing the main window keeps the shortcut active. Choose **Quit** in the tray to exit.
- The app stores prompts as readable SQLite data in `%APPDATA%\PromptAcorn`. Windows protects saved model settings through Electron's secure storage. Keep your Windows account and backup files private.
- Use **Import & export** for a complete JSON backup or a readable Markdown copy. Exports exclude AI settings. JSON imports accept up to 256 MiB, skip identical entries and keep conflicting content separately. For a larger library, quit the app and back up the data directory. To upgrade, quit the running copy and open the new EXE or extract the new ZIP into a fresh folder.
- Windows x64 is the tested platform. There is no cloud sync. [Install and upgrade instructions](INSTALL.md) include offline installation.

## Evidence and source

[Release checks](docs/verification.md) · [Search benchmark](docs/search.md) · [Shortcut timing](docs/hotkey.md) · [AI experiments](docs/ai.md) · [Build from source](docs/development.md) · [MIT license](LICENSE)
