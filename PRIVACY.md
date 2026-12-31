# Data handling / 数据处理

Prompt Lens runs locally. The companion, template CLI and standalone Studio have no analytics, remote optimization, account, automatic update check or integrated payment service. The browser connects to localhost only when you deliberately run the development server. Opening GitHub downloads or issues uses GitHub and your browser.

Prompt Lens 在本地运行，不集成遥测、云端优化、账号、自动更新检查或支付服务。使用开发服务器时浏览器会访问本机。主动访问 GitHub 下载和意向表时适用 GitHub 与浏览器自身的数据处理规则。

| Surface | What it uses | What persists |
| --- | --- | --- |
| Windows | Foreground window identity and accessibility metadata to identify the supported composer. Reads focused plain text on action and compares it during undo availability. | Personal templates, local pack state including one rollback snapshot, language and operational logs. Draft and undo values live in memory. Field values become part of the draft, never part of the saved pack. |
| Studio | Draft, template text and files explicitly opened in the page, including test cases. Reports display case IDs and pass/fail only. Export serializes the template pack only. | Browser language and built-in selection when storage is available. Explicit downloads and copies go to your chosen folder or clipboard. |
| CLI | Explicit file paths, standard input and settings. | Files requested by the caller. Preview outputs the instructions. Protect shell history, redirection and deployment logs. |

- Installed data lives in `%APPDATA%\PromptLens`. Portable data lives in `data` beside the launcher. Files are plain text. Your organization's backups or folder sync may replicate them. Diagnostics rotate near 256 KiB with one predecessor. The app does not deliberately record drafts in logs.
- Windows uses the accessibility value interface, never sends the message, and does not take over the clipboard. Rich content is unsupported. Drafts displayed in Codex remain subject to the host's own processing. Browser session restoration and clipboard sync are controlled by your system.
- Shared packs can influence later instructions. Confirm authorship out of band and review the content. SHA-256 helps compare file contents. It is not a signature. Keep confidential material outside public repositories and issue forms.
- Public inquiries show the GitHub account, title and answers. Send categories only. Any private engagement needs separate terms, including how material is received, stored and removed.

安装版的个人模板、团队包、上一份快照、选择和运行日志保存在 `%APPDATA%\PromptLens`。便携版使用程序旁的 `data`。这些是明文文件，可能被系统同步、备份。桌面端通过辅助功能识别前台输入框，操作时读取纯文本，恢复可用时比对当前内容。草稿和撤销信息暂存内存，不主动记录到日志，不接管剪贴板，不自动发送。Codex 自己对草稿的处理由宿主决定。

离线编辑器仅尝试记住界面语言和内置模板选择。验收报告只显示用例编号和通过情况，不保存用例数据。复制和导出需要主动操作。浏览器可能恢复会话，系统可能同步剪贴板。命令行预览会输出模板正文，请限制日志访问。GitHub 公开询价会公开账号、标题与所选类别。私下合作前另行明确资料交接、保存与清理规则。
