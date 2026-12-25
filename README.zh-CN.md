# Prompt Lens

[![Release](https://img.shields.io/github/v/release/VELIR5/codex-prompt-optimizer?color=4955b3)](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest)
[![Windows x64 Setup](https://img.shields.io/badge/Windows_x64-安装版_EXE-136c55?style=for-the-badge)](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Setup-x64.exe)
[![Windows x64 Portable](https://img.shields.io/badge/Windows_x64-便携版_ZIP-4057ac?style=for-the-badge)](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Portable-x64.zip)

[English](README.md) · **简体中文**

在 Windows 版 Codex 里点一下星光图标，给当前草稿补上任务说明。你可以审阅、继续编辑或恢复原文，发送时机由你决定。

Prompt Lens 使用本地模板，保留原文、代码缩进和 `{{变量}}`。它不会调用模型、读取聊天历史或自动发送。想先试试效果，可以直接用[网页面板](#网页面板)。

## 在 Windows 上开始

两个版本均内置 Node.js，需 Windows x64、Windows PowerShell 5.1 和 Codex 桌面版。更新前请从托盘退出旧版。

- **安装版**。运行 EXE 并确认，程序安装到 `%LOCALAPPDATA%\Programs\PromptLens\app`，创建桌面快捷方式并随登录启动。
- **便携版**。完整解压 ZIP 到可写目录，双击 `Prompt Lens.exe`。配置和日志保存在同目录的 `data` 文件夹，不设置自启动。

程序未做代码签名。下载后可运行 `Get-FileHash .\Prompt-Lens-Setup-x64.exe`，与 [SHA-256 校验值](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/SHA256SUMS.txt)比对。便携版请替换文件名。

<details>
<summary>从源码启动（可选）</summary>

准备好 Git、Node.js 20 或更高版本、Windows PowerShell 5.1 和 Codex 桌面版。在 PowerShell 中运行以下命令，无需安装 npm 依赖。

```powershell
git clone https://github.com/VELIR5/codex-prompt-optimizer.git
cd codex-prompt-optimizer
npm run companion:install
```

安装程序会启动托盘应用，创建桌面快捷方式并设置当前用户登录时启动。请保留项目文件夹。日后可双击桌面上的 **Prompt Lens** 打开，右键托盘图标选择 **Exit Prompt Lens** 可退出。

</details>

## 使用方法

1. 点击 Codex 的消息输入框，输入一段纯文本，例如「登录后又跳回首页，帮我查原因」。
2. 等待片刻，点击工具栏最右按钮旁的渐变星光，或按 `Ctrl+Alt+O`。屏幕右侧空间不足时，图标会移到输入框上方。
3. 检查改写后的草稿。点回转箭头或按 `Ctrl+Alt+Z` 恢复。手动修改内容后，旧的恢复操作会失效。

## 选择模板

右键托盘图标，选择 **Edit templates**。修改 `%APPDATA%\PromptLens\templates.json` 中的 `activeTemplate`，保存后下次优化生效。

| 任务 | 模板 |
| --- | --- |
| 通用请求、代码实现、代码审查 | `task`、`coding`、`review` |
| 故障诊断、需求规划、写作润色 | `debug`、`plan`、`writing` |

例如，选择 `debug` 会提示助手区分现象与预期行为、给出复现步骤，并且仅在你要求修复时改代码。也可以像下面这样定义自己的模板。`language` 控制附加说明的语言，支持 `zh` 和 `en`，原文不会被翻译。

```json
{
  "language": "zh",
  "activeTemplate": "release",
  "templates": {
    "release": { "instruction": "按用户可见变化、兼容性和升级步骤整理发布说明。只使用已提供的事实。" }
  }
}
```

## 兼容性与排查

这是独立的 Windows 辅助工具。它通过 Windows 辅助功能接口识别聚焦的 ProseMirror 输入框，直接读写纯文本。桌面端不使用剪贴板。含文件引用、标签等富文本的草稿可能丢失格式。

- 图标只在支持的输入框获得焦点时显示。若无法识别工具栏，尝试快捷键。旧配置中的 `inputClickOffset` 已停用。
- 若没有反应，请确认托盘应用正在运行，并通过 **Open log** 查看错误。Codex 更新可能改变控件结构。`npm run companion:selftest` 可检查本地优化引擎，`npm run companion:uitest` 可检查模拟草稿的按钮交互。
- 配置格式有误时会临时使用内置模板，保留原文件。

## 网页面板

在项目目录运行 `npm run dev`，打开 [本机面板](http://127.0.0.1:4173)。选择内置模板，输入草稿，按 `Ctrl+Enter` 或点击「立即优化」，再复制结果。浏览器仅记住模板和语言选择，面板独立于桌面配置。

[MIT 许可](LICENSE) · [更新记录](CHANGELOG.md) · [参与贡献](CONTRIBUTING.md) · [安全反馈](SECURITY.md)
