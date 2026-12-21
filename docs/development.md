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

The smoke test launches two real Electron windows, with a temporary SQLite database, a local HTTP fixture and a clipboard substitute. It exercises the desktop from first capture through restart in another language. It saves captures in `work/`. Use `node scripts/showcase.cjs` after the smoke test to create the captioned walkthrough. This step uses Segoe UI Bold on Windows. The video uses cuts between recorded states and simulated model replies.

For the shortcut callback benchmark install Python 3 and run `python scripts/hotkey.py`. It uses a separate Windows desktop. The harness measures application response time with prepared text. See [the limitations](hotkey.md).

## Create a Windows ZIP

```powershell
npm run pack:win
python scripts/verify-install.py
```

The packer builds a new directory inside `release/`, embeds the app icon and version, and creates a ZIP and SHA-256 manifest. It includes Electron, the Windows focus library, bundled UI, licenses and runtime files. The binary is unsigned. The second command checks installation and reinstallation in a disposable Windows desktop using the ZIP and manifest. It needs Python 3 and the development dependencies. To run the UI flow against the unpacked release, pass the full path of its executable to `node scripts/smoke.cjs`.

## Project map

- [Main process](../src/main.ts) owns windows, file dialogs and network requests. [Preload](../src/preload.ts) exposes only [typed operations](../src/contract.ts) to the renderer.
- [Library](../src/library.ts) stores original text, current versions and revisions in SQLite. Only an explicit edit or adoption changes the current body.
- [Settings](../src/settings.ts) separates preferences from library backups. An endpoint change cannot silently reuse a previous key.
- [AI client](../src/ai.ts) uses non-streaming OpenAI-compatible chat completions. [Studio](../src/ui/Studio.tsx) previews edits and runs two explicit test requests.
- [Search](search.md) and [AI evaluation](ai.md) describe the fixtures and measurements. The audit reads committed responses offline. Re-running model experiments consumes the configured account's allowance.

## Credits

The squirrel is an original AI-generated illustration for this project. The UI uses Nunito Sans and Lucide icons. The Windows bundle carries license notices for its dependencies. PromptAcorn is released under the [MIT license](../LICENSE).
