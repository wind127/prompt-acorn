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

### v1.0.3 language switching

On 28 December 2026, all 43 automated tests passed. The [language checks](../scripts/language.cjs) ran on the installed ZIP and the runtime extracted by the [single EXE](https://github.com/wind127/prompt-acorn/releases/download/v1.0.3/PromptAcorn-v1.0.3-win-x64-fast.exe). Both switched between English and Simplified Chinese without reloading the windows. The checks covered unsaved drafts, variable values, comparison inputs, tray labels, history dates, notifications and failed settings saves.

All 185 extracted files matched the ZIP by SHA-256. The [isolated launcher test](../scripts/verify-single.py) confirmed that a second launch restored the same hidden window and that records and revisions survived a restart. Both temporary runtimes were removed. The ZIP was installed and reinstalled with `-NoLaunch` because another copy was running. The tests opened the installed executable separately on a private desktop.

### v1.0.2

The [v1.0.2 single EXE](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64-fast.exe) passed the [isolated Windows test](../scripts/verify-single.py). All 184 extracted files matched the v1.0.2 ZIP by SHA-256. Launching the EXE again restored the hidden window. The test records and revision history survived a restart, and the launcher removed both temporary runtimes.

### Historical startup comparison (v1.0.0)

The [smaller EXE](https://github.com/wind127/prompt-acorn/releases/download/v1.0.0/PromptAcorn-v1.0.0-win-x64-fast.exe) contains the same 184 files as the original ZIP. The [native launcher](../scripts/portable/launcher.c) decodes three Zstandard frames at a time. It uses a fresh temporary folder on each launch. There is no background service or persistent runtime cache.

| Measurement | [Original EXE](https://github.com/wind127/prompt-acorn/releases/download/v1.0.0/PromptAcorn-v1.0.0-win-x64.exe) | New EXE | Reduction |
| --- | ---: | ---: | ---: |
| Download | 154.2 MiB | 122.5 MiB | 20.5% |
| First open | 8.42 s | 5.00 s | 40.6% |
| Restart | 6.63 s | 3.70 s | 44.1% |
| Double-click while hidden | 5.95 s | 3.22 s | 45.9% |

The [comparison script](../scripts/compare-single.py) ran three paired trials on this Windows 11 machine, varying the order. Each value is the median time from process creation to a visible window. The first open in each trial used a new copy, a fresh temporary directory and a test library seeded from the ZIP. Restart reused that library after interrupting the app. The third timing is how long it took a second launch to restore the same hidden window. We did not flush the OS cache, reboot, or include download time and Windows reputation prompts. [All timings and file hashes](single-file-comparison.json) · [Original public download check](single-file.json)

The [single-file test](../scripts/verify-single.py) launched each EXE without arguments in a folder containing only that file. Its name included Chinese characters and a space. Only Windows directories were on the launcher’s PATH. Each extracted file matched the ZIP by SHA-256. The app held the seeded database open. A helper used the bundled library module to add another record. Both records and the original revision history survived the restart.

The second launcher exited normally. The private desktop had no Explorer tray, so the test stopped the main Electron process with exit code 23. The launcher retries cleanup while the last GPU process releases its files. No runtime files remained in the trial folders. This test did not click **Quit** or simulate a power failure.

We downloaded all 128,487,936 bytes from the public link and matched the SHA-256 to the tested build and the published checksum. The [public EXE retest](single-file-fast.json) passed independently of the comparison. The first window opened in 4.91 seconds and the restarted app appeared in 3.27 seconds.

## Public download and reinstall

We tested the published ZIP again through the [installer on main](../scripts/install.ps1). A single slow download was on track to exceed the timeout. The updated installer fetches up to six 4 MiB parts at once and retries a failed part. The [network test](../tests/download.test.ts) uses a local server to send parts out of order and fail one request on purpose.

The [public download check](online-install.json) used PowerShell 7 and the GitHub latest-release endpoint. The installer verified all 159,843,277 bytes against the published SHA-256, opened the app in a fresh profile, then reopened it with the same data after a second install. The original, revision history and group survived. We stopped the slower single-connection test once this check passed. The installer update is on main. The v1.0.0 application and release ZIP are unchanged.

To run that check in an isolated desktop, use `python scripts/verify-install.py --online --shell pwsh.exe` after installing the [development prerequisites](development.md). This downloads and runs the current public release. The verification suite also passed 35 automated tests, including the added retry test.

## What the checks cover

The desktop run selected a phrase to preserve, generated an editable suggestion, inspected the changes, ran both versions on the same input and chose a revision. It found the new version with a phrase missing from the rewritten text, filled a new sample and checked the copied string. A rollback, JSON and Markdown export, reimport, language change and relaunch followed. The test checked that an example key appeared in neither the saved preferences nor the exports as plain text.

The synthetic desktop HTTP server and the real model experiments answer different questions. The server exercised message handling and user actions. The independent model runs tested the editing instructions. The fourth editing strategy regressed on the development tasks and also missed its target on a second unseen set. We reverted it. Both strategies and their results remain public.

The shortcut tests used the registered callback and a separate window in the same process. They included shortcut conflicts, a simulated IME composition event and Escape. They did not measure physical keystrokes, actual typing speed or switching back to a separate application on the user's active desktop. Windows can decline a foreground change.

The installation check used a clean directory and a clean profile on an existing Windows installation. It confirmed the window, wrote synthetic data through the packaged library, closed the window and terminated only the isolated test job before reinstalling. The first release has no previous public version to upgrade from. The two install prompts refer to the same installer. No independent third-party assistant was tested.

All Windows builds are unsigned. For v1.0.3, check the [EXE checksum](https://github.com/wind127/prompt-acorn/releases/download/v1.0.3/PromptAcorn-v1.0.3-win-x64-fast.exe.sha256) or the [ZIP manifest](https://github.com/wind127/prompt-acorn/releases/download/v1.0.3/SHA256SUMS.txt) before use. Checksums establish that a file matches the published bytes. They cannot establish publisher identity.
