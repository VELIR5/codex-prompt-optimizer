## Prompt Lens 0.5.0 · Preview, test and deploy

Hold **Shift** and click the sparkle to preview a draft before applying. A normal click still applies immediately. Inline editors outside the composer are excluded.

Studio now compares changes, suggests the next version, checks sample or custom cases, and shows a SHA-256 digest after export. Check the file before confirming it was saved. The deployment script accepts `-Cases` to block rollout on failing checks. Existing v0.4 packs remain compatible.

- **Prompt-Lens-Studio.html** opens directly in Chrome or Edge. No setup. Exported JSON excludes test drafts.
- **Prompt-Lens-Setup-x64.exe** installs for the current Windows user. Sign-in startup is optional and off on first install. Close previous versions first.
- **Prompt-Lens-Portable-x64.zip** runs from a writable folder. Extract all files before opening **Prompt Lens.exe**.
- Compare the three files with **SHA256SUMS.txt**. The binaries are unsigned.

Desktop requires Windows x64, Windows PowerShell 5.1 and a supported accessible Codex composer. Use plain text. Focus the editor and right-click the sparkle or tray for templates and language. Changing focus may clear undo.

[Deployment guide](https://github.com/VELIR5/codex-prompt-optimizer/blob/v0.5.0/docs/DEPLOYMENT.md) · [Team services](https://github.com/VELIR5/codex-prompt-optimizer/blob/v0.5.0/docs/TEAMS.md)

## 简体中文

按住 **Shift** 点击星光即可先预览再应用，普通单击仍可直接优化。桌面端会排除与发送工具栏不匹配的编辑框。

Studio 支持对照模板变更、建议下一版本、运行样包或自定义用例，以及导出后核对 SHA-256。请在下载成功后确认保存。部署脚本增加 `-Cases` 参数，用例失败时停止分发。兼容 v0.4 模板包。

- **Studio HTML** 可直接用新版 Chrome 或 Edge 打开。导出模板包不包含试用草稿。
- **Setup EXE** 为当前用户安装，可选登录启动，首次安装默认关闭。升级前先退出旧实例。
- **Portable ZIP** 完整解压到可写目录后双击 **Prompt Lens.exe**。
- **SHA256SUMS.txt** 可核对三个文件的摘要。程序未做代码签名。

桌面版需要 Windows x64、Windows PowerShell 5.1 和可识别的 Codex 纯文本输入框。右键星光或托盘切换模板和语言。切换焦点可能使撤销失效。

[部署指南](https://github.com/VELIR5/codex-prompt-optimizer/blob/v0.5.0/docs/DEPLOYMENT.md) · [团队定制与支持](https://github.com/VELIR5/codex-prompt-optimizer/blob/v0.5.0/docs/TEAMS.zh-CN.md)
