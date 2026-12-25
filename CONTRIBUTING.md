# Contributing

On Windows x64, run `./scripts/package-windows.ps1` in PowerShell to build and verify both packages under `output/dist`. The script checks the pinned Node.js archive before extracting the executable and its license. Update the version in package.json, the changelog and RELEASE.md before pushing a matching `vX.Y.Z` tag. The release workflow rebuilds, tests and publishes the assets.

Keep changes focused and preserve local processing. Add regression tests and run `npm run check` before opening a PR.

Keep the Windows script ASCII-only for PowerShell 5.1. Run `npm run companion:selftest` and `npm run companion:uitest` on Windows. These exercise the bridge and form with isolated data. For a desktop release, also check focus changes, split views, optimization and restore in Codex with a disposable draft. Report which app version you tested.
