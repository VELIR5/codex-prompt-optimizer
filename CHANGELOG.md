# Changelog

## 0.5.0

- Preview with Shift+click before changing a Codex draft. Ignore unrelated inline editors and preserve edits made during review.
- Show template differences, suggest a higher version, undo removals and keep edits protected until download confirmation.
- Run sample and custom acceptance cases offline. Gate scripted deployments on the same checks and test filled fields.
- Refresh approved file digests without evicting rollback history. Guard CLI outputs against draft and settings collisions.
- Preserve sign-in and shortcut preferences across Windows upgrades and refuse downgrades.

## 0.4.0

- Request up to six field values at use time without saving them in exported packs.
- Add bilingual offline Studio with highlighted previews, pack authoring and import/export.
- Ship engineering and support samples with fourteen deterministic checks. Add testing and explanation presets and optional keyword selection.
- Review team instructions before import, check version and digest, apply per user and keep one rollback snapshot.
- Switch language or template from the tray or the sparkle menu. Pause the companion from the tray. Clear undo on loss of focus.
- Package the user-level setup wizard, portable ZIP, offline HTML and SHA-256 manifest. The setup wizard now defaults to no sign-in startup.
- Publish deployment, privacy and team service guides with a public, category-only inquiry form.

## 0.3.0

- Ship a per-user Windows x64 installer, a portable ZIP with local settings and SHA-256 checksums.

- Anchor the gradient action to the focused Codex editor and show a distinct restore arrow.
- Replace simulated clicks and clipboard transfers with Windows UI Automation and UTF-8 pipes. Older coordinate overrides are ignored.
- Recheck the editor and draft before writing. Restore only an unchanged result in the same editor.
- Add planning and debugging templates, preserve outer whitespace and avoid repeated wrappers.
- Clear outdated browser results, remember the template and improve narrow layouts.
- Add Windows UI checks and cross-platform continuous integration.

## 0.2.0 - 2026-10-03

### Fixed

- Windows companion no longer pastes stale clipboard content when the Codex composer is empty.
- Companion errors (empty or non-text clipboard, broken config, missing Node.js) are reported via tray balloons and a log file instead of silently terminating the process.
- An invalid `templates.json` is never deleted; built-in templates are used temporarily and the user is warned.
- Code indentation and inner spacing are preserved during optimization.
- Autostart registers only once (HKCU Run key); the legacy Startup shortcut and scheduled task are removed and a single-instance guard prevents duplicates.
- The floating button no longer clicks fixed coordinates when Codex is already focused; the fallback offset is configurable.
- The companion's message loop no longer swallows window messages, and it waits for Ctrl/Alt to be released before sending keys.
- Host adapter writes are visible to React-controlled inputs and contenteditable editors; restoring never overwrites edits made after optimizing.
- Dev server requests can no longer escape `src/` (e.g. `/%2e%2e/package.json`).
- The panel language switch now translates the whole UI.

### Changed

- The companion and the panel share one optimizer through `scripts/optimize-cli.mjs` (requires Node.js at runtime).
- `templates.json` gains `language` and `inputClickOffset`; built-in templates no longer need to be listed. Default output language is Chinese.
- Added a tray menu (edit templates, open log, exit) and `npm run companion:selftest`.
- `companion:install` starts the companion immediately; `companion:uninstall` stops running instances.
- Removed the non-functional panel settings button.
- `format:check` performs real checks (UTF-8, LF, whitespace, JSON, JS and PowerShell syntax).

## 0.1.0 - 2026-09-08

- Initial release of the deterministic Prompt Lens optimizer.
- Added bilingual panel, templates, copy/restore actions, tests, and documentation.
- Added a host adapter that injects an optimize/restore action into dynamic Codex-like composers.
- Added a Windows companion with global optimize/restore hotkeys and startup installation.
