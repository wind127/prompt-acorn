# Building and checking PromptAcorn

Use Windows x64 and Node.js 22.17 or a compatible newer LTS with npm. The release checks used Windows 11 x64, Node 22.17.1 and the Electron version pinned in the lockfile. The first start fetches the Electron runtime. A model is optional.

```powershell
npm ci
npm start
```

This compiles the main process and isolated preload with TypeScript, bundles the React UI with Vite and opens the desktop app. There is no local web server. Set `PROMPTACORN_HOME` to a new test directory before launch to keep a development profile separate from your normal library.

## Verify changes

```powershell
npm run typecheck
npm test
npm run build
npm run smoke
npm run bench
npx tsx eval/ai-audit.ts
.\tests\install.ps1
```

The smoke test launches two real Electron windows, with a temporary SQLite database, a local HTTP fixture and a clipboard substitute. It exercises the desktop from first capture through restart in another language. It saves captures in `work/`.

The [language checks](../scripts/language.cjs) switch between English and Simplified Chinese in both directions without reloading either window. They check open drafts, settings errors, history dates, notifications, tray labels and file dialog titles. The English checks also scan labels, tooltips and placeholders for untranslated Chinese. `npm test` covers rejected settings changes and the language shown when startup fails.

## Rebuild the v1.0.2 walkthroughs

Extract the [v1.0.2 Windows x64 ZIP](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64.zip) into an empty directory. The capture script checks that version to reproduce the published demo. Run the following from the repository root in a separate Windows test session with Microsoft Edge installed. Pass the path to the unpacked app. The capture script opens real windows and needs the demo shortcuts to be available.

```powershell
node scripts/capture-demo.cjs .\release\unpacked\PromptAcorn.exe
node scripts/showcase.cjs
```

The first script uses a fresh profile for each language. It records window images and control positions in `work/demo/` using fictional notes, an in-memory model list and reply, and a clipboard substitute. The second script adds captions and pointer cues to those images using a headless canvas. It writes the silent MP4s and looping GIFs to `release/` and updates the GIFs and reduced-motion stills in `docs/media/`. Review both languages before publishing.

To rebuild just the Codex GIFs and their still images, pass `--codex` to both commands.

```powershell
node scripts/capture-demo.cjs .\release\unpacked\PromptAcorn.exe --codex
node scripts/showcase.cjs --codex
```

This mode draws a labelled Codex input using the example from each README. It opens Quick capture through the app API, simulates shortcut availability and inserts the sample without accessing the system clipboard. The capture test checks the search highlight and copied text against the example. No Codex account is needed.

For the shortcut callback benchmark install Python 3 and run `python scripts/hotkey.py`. It uses a separate Windows desktop. The harness measures application response time with prepared text. See [the limitations](hotkey.md).

## Create a Windows ZIP

```powershell
npm run pack:win
python scripts/verify-install.py
```

The packer builds a new directory inside `release/`, embeds the app icon and version, and creates a ZIP and SHA-256 manifest. It includes Electron, the Windows focus library, bundled UI, licenses and runtime files. The binary is unsigned. The second command checks installation and reinstallation in a disposable Windows desktop using the ZIP and manifest. It needs Python 3 and the development dependencies. To run the UI flow against the unpacked release, pass the full path of its executable to `node scripts/smoke.cjs`.

## Build the single-file EXE

Start with the Windows x64 ZIP and its `SHA256SUMS.txt` from `npm run pack:win`. The following tools are for developers. Users only need the [single EXE](../INSTALL.md#run-the-single-exe).

1. Extract [w64devkit x64 2.12.1](https://github.com/skeeto/w64devkit/releases/tag/v2.12.1) under `work/compiler/`. The SHA-256 of `w64devkit-x64-2.12.1.7z.exe` is `4b83a2d99084cd47a63d7845cfcf6cb21423a2b941ef59f7b17d152d82e3333a`.
2. Save the [Zstandard 1.5.7 source archive](https://github.com/facebook/zstd/releases/download/v1.5.7/zstd-1.5.7.tar.gz) as `work/zstd-1.5.7.tar.gz`. The [build script](../scripts/portable/build.cjs) verifies its SHA-256 and extracts the library and license with Windows `tar.exe`.
3. From the project root, run the following commands in PowerShell.

```powershell
$env:Path = (Resolve-Path work/compiler/w64devkit/bin).Path + ';' + $env:Path
npm run pack:single
python scripts/verify-single.py
```

The [packer](../scripts/pack-single.cjs) checks the ZIP against its manifest and the app metadata against the project version. It creates `*-fast.exe` and `*-fast.exe.sha256` under `release/`. Move any previous build of the same filename and its checksum out of that directory before rebuilding.

The [payload builder](../scripts/portable/payload.cjs) groups the original ZIP files into 16 MiB Zstandard frames with checksums. The [native launcher](../scripts/portable/launcher.c) decodes up to three frames concurrently, writes the application to a fresh temporary directory, then opens it as the current user. It keeps no persistent runtime cache. Choose **Quit** in the tray to let it remove the temporary files. The library stays in `%APPDATA%\PromptAcorn`. The Windows builds are unsigned. The launcher includes the [Zstandard](third-party/zstd-LICENSE.txt) and [MinGW-w64](third-party/MinGW-w64-runtime.txt) notices in its resources.

For a [startup comparison](verification.md#single-file-windows-exe), put the original `*-win-x64.exe`, new `*-win-x64-fast.exe` and matching ZIP in `release/`. Run `python scripts/compare-single.py`. It runs three paired trials on a private desktop and writes JSON under `work/`. To rebuild the original launcher, put the Unicode compiler from [NSIS 3.13](https://nsis.sourceforge.io/Download) on PATH and use `npm run pack:single -- --legacy`.

## Project map

- [Main process](../src/main.ts) owns windows, file dialogs and network requests. [Preload](../src/preload.ts) exposes only [typed operations](../src/contract.ts) to the renderer.
- [Library](../src/library.ts) stores original text, current versions and revisions in SQLite. Only an explicit edit or adoption changes the current body.
- [Settings](../src/settings.ts) separates preferences from library backups. An endpoint change cannot silently reuse a previous key.
- [AI client](../src/ai.ts) uses non-streaming OpenAI-compatible chat completions. [Studio](../src/ui/Studio.tsx) previews edits and runs two explicit test requests.
- [Search](search.md) and [AI evaluation](ai.md) describe the fixtures and measurements. The audit reads committed responses offline. Re-running model experiments consumes the configured account's allowance.

## Credits

The squirrel is an original AI-generated illustration for this project. The UI uses Nunito Sans and Lucide icons. The Windows bundle carries license notices for its dependencies. PromptAcorn is released under the [MIT license](../LICENSE).
