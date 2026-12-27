# Build and contribute

Use Node.js 24 for release builds. The Windows companion uses Windows PowerShell 5.1. Keep PowerShell files ASCII-only and put localized strings in scripts/strings.json.

```sh
git clone https://github.com/VELIR5/codex-prompt-optimizer.git
cd codex-prompt-optimizer
npm ci --ignore-scripts
npm run check
npm run studio:test
npm run dev
```

Open [the loopback server](http://127.0.0.1:4173). Studio smoke tests use an installed Chrome browser. `npm run studio:build` creates a self-contained offline page under `output/studio`. Build dependencies are locked and are not needed by users of the Windows packages.

On Windows, run `npm run companion:selftest` for the Node bridge and `npm run companion:uitest` for the isolated editor, tray choices, import review and rollback. Both use temporary settings. For interactive development, run `powershell.exe -NoProfile -STA -File scripts/windows-companion.ps1 -Portable` in a shell that permits local scripts. This uses the ignored data directory. Check your tray for an existing instance first.

## Release checks

- Review source, synthetic test data, [data handling](PRIVACY.md) and [security](SECURITY.md). Keep private templates and support requests outside this repository.
- Check empty and changed drafts, focus switching, split panes, rich content limitations, undo, menu and pause in the supported desktop client. Record which app build was tested.
- Run `./scripts/package-windows.ps1` in PowerShell on Windows x64. The script checks the Node and NSIS archives, verifies the portable payload and runs packaged tests. Use `-NodeArchive` and `-NsisArchive` for pinned offline archives.
- The installer lifecycle test is restricted to a clean GitHub-hosted Windows VM. Check it before tagging. Verify the app menu, shortcut, optional startup choice and settings after upgrading.
- Update package.json, the lockfile, Studio footer, release notes and changelog. Push a matching `vX.Y.Z` tag only after the commit passes checks. Verify the public release and the checksums of all downloads.
- Avoid absolute paths to local project folders in issues and docs. Never include credentials or customer data in a bug report.
