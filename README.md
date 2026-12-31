# Prompt Lens

[![Release](https://img.shields.io/github/v/release/VELIR5/codex-prompt-optimizer?color=4955b3)](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest)
[![Windows x64 Setup](https://img.shields.io/badge/Windows_x64-Setup_EXE-136c55?style=for-the-badge)](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Setup-x64.exe)
[![Windows x64 Portable](https://img.shields.io/badge/Windows_x64-Portable_ZIP-4057ac?style=for-the-badge)](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Portable-x64.zip)

**English** · [简体中文](README.zh-CN.md)

Click the sparkle in Codex on Windows to add reusable instructions to your draft. Review, edit or restore before sending. **Free and open source. No account or API key.** Prompt Lens uses local templates and rules. It never calls a model or submits your message.

**[Download offline Studio](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Studio.html)** · [Team services](docs/TEAMS.md) · [Public inquiry for a private quote](https://github.com/VELIR5/codex-prompt-optimizer/issues/new?template=team.yml)

## Start in one minute

| Goal | Download |
| --- | --- |
| Try a draft or design a pack | Open [Studio HTML](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Studio.html) in recent Chrome or Edge. Select English, then Try an example and Preview. |
| Work in Codex Desktop | Run [Windows x64 Setup](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Setup-x64.exe). Sign-in startup is optional and off by default. |
| Run without registering startup | Extract the [portable ZIP](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Portable-x64.zip) to a writable folder and open `Prompt Lens.exe`. |

Both Windows builds include Studio and Node.js. They require Windows PowerShell 5.1 and a supported Codex desktop editor. Quit previous instances from the tray before updating. Builds are unsigned. Download from this repository and compare [SHA-256 checksums](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/SHA256SUMS.txt).

1. Focus the Codex message box and type “Signing in redirects users to the home page. Find the cause before changing code.”
2. Right-click the sparkle or tray icon. Choose **语言 → English**, then **Templates → Debugging**. Refocus your draft. Click the sparkle or press `Ctrl+Alt+O` to add instructions asking for evidence and reproduction steps.
3. Hold **Shift** and click the sparkle to preview first. Cancel leaves the original draft intact. While the unchanged editor still has focus, click the arrow or press `Ctrl+Alt+Z` to restore. Edits or focus changes can clear undo.

![Preview of a bug triage template in offline Studio](docs/en-preview.png)

## Share a team workflow

Open Studio from the tray. Choose **Team packs → Engineering sample → Bug triage → Try on draft**. Edit the instruction, review **Changes**, bump the version and run **Template checks**. You can load your own cases. These check instructions and draft preservation without calling a model.

Export JSON, verify the downloaded file against the displayed SHA-256, then click **Confirm saved**. A canceled download leaves edits protected. **Exports exclude drafts, field values and test cases.** Changes only live in the current page until saved.

Use `{{field:project}}` in a pack instruction to request a project name at use time. Up to six fields of 160 characters each are supported. Entered values stay out of exported packs. Placeholders in the draft remain literal.

Members choose **Review a pack** in the tray, inspect the source, digest and instructions, then select a team template explicitly. Each profile keeps one active pack and one rollback snapshot. Use the [deployment guide](docs/DEPLOYMENT.md) for scripted rollout and acceptance tests.

The eight presets cover tasks, implementation, review, debugging, planning, writing, testing and explanation. **Auto match** uses first-line keywords. Legacy templates are available through **Personal template file** and **Templates → Personal settings**. The configuration accepts `zh` or `en` for `language`.

Core features, example packs and deployment tools are free. See [team services and acceptance criteria](docs/TEAMS.md) for custom packs, rollout pilots or support. The [inquiry form](https://github.com/VELIR5/codex-prompt-optimizer/issues/new?template=team.yml) exposes your GitHub identity and selections publicly. Leave out contact details, customer information and real prompts. Pricing is discussed privately.

## Compatibility

- This independent Windows utility supports plain-text drafts. Mentions and file references may lose formatting. If a Codex update changes the editor, use Studio.
- The sparkle appears only with a supported editor focused. Check the tray for pause status and **Open log**. Desktop actions do not use the clipboard.
- Installed settings live under `%APPDATA%\PromptLens`. Portable settings live under `data` beside the executable. Protect local template files as plaintext.

[Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [Build and contribute](CONTRIBUTING.md) · [MIT](LICENSE)
