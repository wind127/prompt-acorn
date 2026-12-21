# PromptAcorn 1.0 checks

Tested on 21 December 2026 on Windows 11 x64 build 22631, Ryzen 5 4600H, Node 22.17.1 and Electron 45.8.2. The library and keyboard timing targets passed. **The AI quality target was missed.** Review a suggestion and its test output before using it. Generating an edit never replaces the original by itself.

| Check | Acceptance target | Observed on the release candidate |
| --- | --- | --- |
| Search | At least 95 of 100 targets in the top three, p95 ≤150 ms | 100 of 100, p95 26.4 ms over 10,000 synthetic prompts and 3,298 revisions. Storage layer only |
| Quick capture | p95 ≤300 ms to input, every prepared capture and return ≤5 s | 100 of 100 saved. Input p95 37.80 ms. Slowest prepared round trip 109.86 ms |
| AI editing | At least 12 wins and at most 2 losses in 20 unseen comparisons | The shipped editing policy produced 6 wins, 5 ties and 9 losses. All 20 locked phrases and variable sets survived |
| Stored data | Original retained through edits, restore, interruption and reinstallation | SQLite and backup tests passed. Reinstalling the same ZIP retained a multi-version record |
| Desktop | Save, edit, test, retrieve, copy, restore and restart | Passed with the unpacked Windows executable, a local HTTP fixture, a temporary library and a clipboard substitute |
| Installation | Clean profile and second installation, visible responsive window | Passed on a separate Windows desktop with Windows PowerShell 5.1. Simulated release and upgrade tests also ran on PowerShell 7 |

[Machine-readable checks](checks.json) · [Search fixture and earlier run](search.md) · [Shortcut samples and timing boundary](hotkey.md) · [AI results, failures and frozen prompts](ai.md) · [Reproduction instructions](development.md)

## Single-file Windows EXE

We downloaded the [public EXE](https://github.com/wind127/prompt-acorn/releases/download/v1.0.0/PromptAcorn-v1.0.0-win-x64.exe) and verified all 161,655,201 bytes against the SHA-256 of the tested local build. The [single-file test](../scripts/verify-single.py) launched it with no arguments in a folder containing only that file. The folder name included Chinese characters and a space. Only Windows directories were on the launcher's PATH.

On a private Windows desktop the main window appeared in 8.3 seconds and took 11.8 seconds to open after a restart. The [recorded run](single-file.json) reports elapsed time to a visible window on one machine. It excludes download time and browser or Windows reputation prompts.

Each of the 184 extracted files matched the ZIP by SHA-256. A helper used the ZIP's library module to prepare a record and its history. We checked that the app held that database open, wrote another record through the EXE's bundled library module and verified both records after restarting.

Launching the EXE again while the app was hidden restored the same window. The second launcher exited normally. The test desktop had no Explorer tray, so the test stopped the main Electron process with exit code 23 to exercise interruption and cleanup. An early build left mapped files behind while the GPU process was still exiting. The launcher now waits 2.5 seconds after the app exits. Both launches left zero files in the isolated temporary directories. The test did not click **Quit** or simulate a machine losing power.

## Public download and reinstall

We tested the published ZIP again through the [installer on main](../scripts/install.ps1). A single slow download was on track to exceed the timeout. The updated installer fetches up to six 4 MiB parts at once and retries a failed part. The [network test](../tests/download.test.ts) uses a local server to send parts out of order and fail one request on purpose.

The [public download check](online-install.json) used PowerShell 7 and the GitHub latest-release endpoint. The installer verified all 159,843,277 bytes against the published SHA-256, opened the app in a fresh profile, then reopened it with the same data after a second install. The original, revision history and group survived. We stopped the slower single-connection test once this check passed. The installer update is on main. The v1.0.0 application and release ZIP are unchanged.

To run that check in an isolated desktop, use `python scripts/verify-install.py --online --shell pwsh.exe` after installing the [development prerequisites](development.md). This downloads and runs the current public release. The verification suite also passed 35 automated tests, including the added retry test.

## What the checks cover

The desktop run selected a phrase to preserve, generated an editable suggestion, inspected the changes, ran both versions on the same input and chose a revision. It found the new version with a phrase missing from the rewritten text, filled a new sample and checked the copied string. A rollback, JSON and Markdown export, reimport, language change and relaunch followed. The test checked that an example key appeared in neither the saved preferences nor the exports as plain text.

The synthetic desktop HTTP server and the real model experiments answer different questions. The server exercised message handling and user actions. The independent model runs tested the editing instructions. The fourth editing strategy regressed on the development tasks and also missed its target on a second unseen set. We reverted it. Both strategies and their results remain public.

The shortcut tests used the registered callback and a separate window in the same process. They included shortcut conflicts, a simulated IME composition event and Escape. They did not measure physical keystrokes, actual typing speed or switching back to a separate application on the user's active desktop. Windows can decline a foreground change.

The installation check used a clean directory and a clean profile on an existing Windows installation. It confirmed the window, wrote synthetic data through the packaged library, closed the window and terminated only the isolated test job before reinstalling. The first release has no previous public version to upgrade from. The two install prompts refer to the same installer. No independent third-party assistant was tested.

Both builds are unsigned. Check the [EXE checksum](https://github.com/wind127/prompt-acorn/releases/download/v1.0.0/PromptAcorn-v1.0.0-win-x64.exe.sha256) or the [ZIP manifest](https://github.com/wind127/prompt-acorn/releases/download/v1.0.0/SHA256SUMS.txt) before use. Checksums establish that a file matches the published bytes. They cannot establish publisher identity.
