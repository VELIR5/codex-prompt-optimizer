# Prompt Lens

[![Release](https://img.shields.io/github/v/release/VELIR5/codex-prompt-optimizer?color=4955b3)](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest)
[![Windows x64 Setup](https://img.shields.io/badge/Windows_x64-%E5%AE%89%E8%A3%85%E7%89%88_EXE-136c55?style=for-the-badge)](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Setup-x64.exe)
[![Windows x64 Portable](https://img.shields.io/badge/Windows_x64-%E4%BE%BF%E6%90%BA%E7%89%88_ZIP-4057ac?style=for-the-badge)](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Portable-x64.zip)

[English](README.md) · **简体中文**

在 Windows 版 Codex 中点一下星光图标，为当前草稿添加可复用的任务说明。发送前可编辑或恢复。**免费开源、无需账号、无需 API 密钥**。Prompt Lens 通过本地规则与模板工作，不会调用模型或自动发送。

**[下载离线 Studio](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Studio.html)** · [团队服务](docs/TEAMS.zh-CN.md) · [团队询价（公开意向表）](https://github.com/VELIR5/codex-prompt-optimizer/issues/new?template=team.yml)

## 一分钟上手

| 想做什么 | 选择 |
| --- | --- |
| 先试效果或制作模板 | 下载 [Studio HTML](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Studio.html)，用新版 Chrome 或 Edge 打开，点「试用示例」和「生成预览」 |
| 在 Codex 里直接操作 | 下载 [Windows x64 安装版](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Setup-x64.exe)，完成向导。登录自启可选，默认关闭 |
| 不更改登录设置 | [便携 ZIP](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/Prompt-Lens-Portable-x64.zip) 完整解压到可写目录，双击 `Prompt Lens.exe` |

两个 Windows 版本均内置 Node.js 和 Studio。需要 Windows PowerShell 5.1 和可识别的 Codex 桌面输入框。升级前从托盘退出旧实例。程序未签名，请从本仓库下载并核对 [SHA-256](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest/download/SHA256SUMS.txt)。

1. 在 Codex 点击消息输入框，输入「登录后跳回首页，请定位原因，先不要改代码」。
2. 右键星光或托盘图标，在「切换模板」中选「故障诊断」。回到草稿，左键点星光或按 `Ctrl+Alt+O`。添加的说明会要求区分实际和预期行为，并根据证据给出复现步骤。
3. 想先看效果，按住 **Shift** 再点星光。取消会保留原文。应用后保持输入框焦点，点回转箭头或按 `Ctrl+Alt+Z` 可恢复原文。编辑或切换焦点后，恢复可能失效。

![离线 Studio 使用工程协作样包预览缺陷分诊指令](docs/zh-studio.png)

## 让团队使用同一套模板

从托盘打开离线编辑器，依次选择「团队模板包 → 工程协作样包 → 缺陷分诊 → 用草稿试一下」。修改后查看「本次变更」，提升版本号并运行「模板验收」。也可加载自己的用例，检查指令和原文保留情况。测试不评价模型回答。

导出 JSON 后，核对下载文件与页面上的 SHA-256，再点「确认已保存」。取消下载后仍保留修改提醒。**导出不包含草稿、字段填写值和验收用例**。未保存的编辑仅暂存在当前页面。

在模板指令中加入 `{{field:项目名}}`，使用时即可填写项目名。最多六个字段，每项 160 个字符，值不会随模板导出。原始草稿中的占位符不参与替换。

成员从托盘选择「审阅并导入模板包」，核对来源、摘要和所有指令，再选择要使用的团队模板。每个用户可保留一套当前团队包与上一次的快照。管理员可用[部署指南](docs/DEPLOYMENT.md)完成批量分发和验收。

内置任务、代码、审查、诊断、规划、写作、测试、讲解八个模板。「自动匹配」按第一行关键词选模板。已有个人模板可通过「个人配置文件」编辑，在「切换模板」中选「个人设置」生效。高级配置中可设 `language` 为 `zh` 或 `en`。

免费使用核心、样包和部署工具。需要定制模板、部署试点或维护支持的团队可查看[服务与验收范围](docs/TEAMS.zh-CN.md)。[意向表](https://github.com/VELIR5/codex-prompt-optimizer/issues/new?template=team.yml)会公开 GitHub 身份和选择项，请勿提交联系方式、客户信息和真实内容。报价私下协商。

## 使用边界

- 这是独立的 Windows 辅助工具。仅支持纯文本草稿。提及、文件引用等富文本可能丢失格式。控件结构变化时请使用 Studio。
- 按钮仅在支持的输入框聚焦时显示。检查托盘是否暂停，选择「打开日志」排查。桌面端不占用剪贴板。
- 安装版数据位于 `%APPDATA%\PromptLens`。便携版数据位于程序旁的 `data`。模板明文保存在本机，按内部资料管理。

[隐私](PRIVACY.md) · [安全反馈](SECURITY.md) · [更新记录](CHANGELOG.md) · [构建与贡献](CONTRIBUTING.md) · [MIT](LICENSE)
