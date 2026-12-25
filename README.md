# Prompt Lens

**English** · [简体中文](README.zh-CN.md)

Click the sparkle beside the Codex composer on Windows to add instructions to your draft. Review, edit, or restore it before you send.

Local templates preserve your original wording, indentation and `{{placeholders}}`. Prompt Lens makes no model calls, reads no conversation history and never submits a message. Try the [browser panel](#browser-panel) for a standalone preview.

## Get started on Windows

With Git, Node.js 20+, Windows PowerShell 5.1 and Codex Desktop available, run these commands in PowerShell. There are no npm dependencies to install.

```powershell
git clone https://github.com/VELIR5/codex-prompt-optimizer.git
cd codex-prompt-optimizer
npm run companion:install
```

The installer starts the tray app, creates a desktop shortcut and registers it for sign-in. Keep the project folder in place. Double-click **Prompt Lens** to start it manually or choose **Exit Prompt Lens** from the tray to quit.

1. Focus the Codex message box and type a plain-text draft such as “Find out why signing in redirects me to the home page.”
2. Allow a moment for the gradient sparkle to appear beside the rightmost toolbar button. Click it or press `Ctrl+Alt+O`. On narrow screens the icon moves above the composer.
3. Review the result. Click the curved arrow or press `Ctrl+Alt+Z` to restore. Editing the result invalidates the previous restore action.

## Choose a template

Right-click the tray icon and choose **Edit templates**. Set `activeTemplate` in `%APPDATA%\PromptLens\templates.json`. Changes apply on the next optimization.

| Task | Template |
| --- | --- |
| General, implementation, code review | `task`, `coding`, `review` |
| Troubleshooting, planning, writing | `debug`, `plan`, `writing` |

For example, `debug` asks for observed and expected behavior, reproduction steps and code changes only when requested. You can also define a custom template. Set `language` to `en` or `zh` (default) for the added instructions. Your draft stays in its original language.

```json
{
  "language": "en",
  "activeTemplate": "release",
  "templates": {
    "release": { "instruction": "Write release notes covering user-visible changes, compatibility and upgrade steps. Use only the supplied facts." }
  }
}
```

## Compatibility and troubleshooting

The independent Windows companion uses Windows UI Automation to access the focused ProseMirror editor as plain text. It leaves the clipboard alone. Rich content such as mentions and file references may lose formatting.

- Focus a supported editor to show the icon. If the toolbar cannot be identified, try the shortcut. The legacy `inputClickOffset` setting is ignored.
- Check the tray and choose **Open log** for errors. Codex updates may change accessibility support. Run `npm run companion:selftest` for the local engine and `npm run companion:uitest` for button interactions with a simulated draft.
- Invalid configuration falls back to built-ins and leaves your file intact.

## Browser panel

Run `npm run dev` in the project folder and open the [local panel](http://127.0.0.1:4173). Choose a built-in template, enter your draft, press `Ctrl+Enter` or click **Optimize**, then copy the result. The panel remembers only the language and template selection, independently of desktop settings.

[MIT license](LICENSE) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
