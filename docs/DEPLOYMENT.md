# Team deployment / 团队部署

Windows x64 · Windows PowerShell 5.1 · one user profile per deployment. Run the following commands in the intended user's session. No administrator or cloud account is required. Use an approved software channel. Enterprises that block unsigned programs or PowerShell should test policy compatibility before rollout.

每个 Windows 用户独立部署。下列命令需在目标用户会话内运行。两种 Windows 包都内置 Node.js。程序尚未签名，先在试点设备核对组织策略。默认不登录自启，交互安装时可勾选。便携版保存在可写目录。不要把定制包或数据目录提交到公共仓库。

## 1. Pilot the build / 先试点

Use the [release page](https://github.com/VELIR5/codex-prompt-optimizer/releases/latest) and compare the SHA-256 against a value your administrator approved independently. A matching digest checks the bytes. It does not identify the publisher. Close any existing tray instance before replacing it.

在下载目录核对管理员另行确认的摘要。摘要用于比对文件内容，不能证明发布者身份。更新前请退出系统托盘中的旧实例。以下示例安装到当前用户，静默模式不会启动程序。

```powershell
$setup = (Resolve-Path '.\Prompt-Lens-Setup-x64.exe').Path
$expected = Read-Host 'Approved setup SHA-256'
if ((Get-FileHash -LiteralPath $setup).Hash -ne $expected) { throw 'Unexpected setup file' }
$result = Start-Process -FilePath $setup -ArgumentList '/S' -PassThru -Wait -WindowStyle Hidden
if ($result.ExitCode -ne 0) { throw "Setup returned $($result.ExitCode)" }
$base = Join-Path $env:LOCALAPPDATA 'Programs\PromptLens\app'
$settings = Join-Path $env:APPDATA 'PromptLens'
Set-Location -LiteralPath $base
```

For portable installations, set `$base` to the extracted directory, `$settings = Join-Path $base 'data'` and change to that base directory. Keep the old ZIP and a private copy of settings before upgrading. For signed-only environments, have IT review the source and approve its own build process.

便携版将 `$base` 设为解压目录，设置 `$settings = Join-Path $base 'data'` 并切换到解压目录。升级前备份旧版本和配置。安装程序退出码 10 表示实例仍在运行，11 表示系统不匹配，12 表示写入或替换未完成。请保留旧目录，核对权限和剩余空间再重试。

Setup exit code 13 means the installed version is newer. Upgrades retain existing sign-in and desktop shortcut preferences.

退出码 13 表示已安装更新版本。升级沿用当前登录启动和桌面快捷方式选择。

## 2. Review a pack / 审阅模板包

Use `{{field:project}}` in a pack instruction for an interactive field. Per language, at most six distinct names and 24 occurrences are allowed. Each name takes 1–32 letters (ASCII or Han), digits, hyphens or underscores. Cases can supply synthetic values.

模板指令中可以加入 `{{field:项目名}}`。每种语言最多六个不同字段，合计出现不超过 24 次，名称可用 1 至 32 个汉字、英文字母、数字、连字符或下划线。桌面端与 Studio 在使用时填写。命令行验收也可提供虚构的字段值。

A pack is UTF-8 JSON with a maximum size of 256 KiB. Use Studio for authoring or edit the bundled examples. Each contains a pack ID, a name, a numeric three-part version and 1–50 templates. IDs are unique within the pack, start with a lowercase letter and permit lowercase letters, digits and hyphens up to 48 characters. Keep names within 80 and each instruction within 4,000 UTF-16 units. Optional English variants use `nameEn` and `instructionEn`. IDs remain stable across updates. A changed pack needs a higher version. The first installation has no team selection unless an administrator specifies one.

每台设备同一用户同时保留一套团队包和一次回退快照。模板包为 UTF-8 JSON，最多 256 KiB 和 50 条模板。ID 最多 48 位，以小写字母开头，只含小写字母、数字和连字符。名称最多 80 个 UTF-16 单元，每种语言的指令最多 4,000 个。升级保持 ID 不变并提升三段式版本号。英文可选字段为 `nameEn`、`instructionEn`。模板不会执行脚本，但内容会影响你稍后发送给模型的指令。审阅全文，拒绝索取凭证、泄露数据或扩大权限的内容。

```powershell
$pack = (Resolve-Path '.\packs\engineering.json').Path
.\runtime\node.exe .\scripts\team.mjs validate $pack --cases .\packs\engineering.cases.json
$cases = (Resolve-Path '.\packs\engineering.cases.json').Path
$approved = Read-Host 'Approved pack SHA-256'
.\scripts\deploy-pack.ps1 -Pack $pack -Sha256 $approved -Settings $settings -Cases $cases -ReviewOnly
.\scripts\deploy-pack.ps1 -Pack $pack -Sha256 $approved -Settings $settings -Cases $cases -WhatIf
```

The optional cases file checks required and forbidden phrases in the added instructions, exact draft preservation after newline normalization and repeat runs. It does not measure model quality. Use fictional inputs and generic case IDs. Review emits the full instructions. Keep the output out of shared logging systems. Distribute reviewed bytes and a separately confirmed SHA-256.

可选的验收用例检查新增说明中的必含和禁用短语、统一换行后原文保留和重复执行行为，不评价模型回答质量。请使用虚构草稿与匿名用例编号。审阅输出包含完整指令，不应进入公共日志。审核人确认内容后将文件和摘要分渠道交付。预演不会写入状态。可通过托盘「审阅并导入模板包」进行同样的人工审阅。

## 3. Apply and verify / 部署与验收

Pass `-Cases` to require successful checks before deployment. Use the same JSON array in Studio, with 1–200 synthetic cases up to 512 KiB. Omit `fields` to check the original placeholders or supply every named field for that language. Keep required phrases in `includes` and forbidden ones in `excludes`.

使用 `-Cases` 时，用例失败将阻止部署。Studio 支持同一份用例文件。JSON 数组包含 1 至 200 条虚构用例，最多 512 KiB。省略 `fields` 会检查原始占位符，填写时需提供该语言版本中的全部字段。下例适用于含有指令「评估 {{field:项目}} 的风险」的自定义模板 `pilot`。

```json
[
  {
    "id": "pilot-zh",
    "language": "zh",
    "template": "pilot",
    "fields": { "项目": "示例" },
    "draft": "测试 {{ticket}}",
    "includes": ["评估 示例 的风险"],
    "excludes": ["直接发布"]
  }
]
```

```powershell
.\scripts\deploy-pack.ps1 -Pack $pack -Sha256 $approved -Settings $settings -Cases $cases -Template triage
.\runtime\node.exe .\scripts\team.mjs status --dir $settings
```

Omit `-Template` to let members choose. Replacing a different pack requires `-Replace`. Repeating an identical deployment is safe. Tools write a local state file with a lock and atomic rename. If a deployment is interrupted, verify that all writers stopped before an administrator removes a stale `team-state.json.lock`. A malformed state blocks changes. Preserve it and restore from an approved backup. Keep the pack and all backups private.

省略 `-Template` 时由成员决定启用哪一条，更换不同 ID 的包需要加 `-Replace`。同一包可重复部署。检查版本和选中项后打开 Prompt Lens，用无敏感信息的草稿验证图标、原文、占位符、撤销及手动编辑保护。分批推广，使用现有软件分发系统逐用户执行，不具备远程强制策略。若进程异常中断，管理员应确认没有其他写入者后再处理残留锁文件。损坏的状态文件请先保留并用可信备份恢复。

## 4. Recovery drill / 回退演练

If a pilot fails, stop wider rollout. Confirm the current ID and previous snapshot in status before issuing a single rollback. It restores the previous pack, template selection and language. There is no redo stack. Independently back up settings for older versions. Do not downgrade binaries by running an old installer over the current one.

若试点失败，暂停推广。先核对 status 中的当前包和上一份快照。以下命令恢复上一次导入前的模板包、语言和选择，不会改动个人配置。回退只能执行一次。需要更早版本时使用独立备份。

```powershell
.\runtime\node.exe .\scripts\team.mjs rollback --dir $settings
.\runtime\node.exe .\scripts\team.mjs status --dir $settings
```

[Services](TEAMS.md) · [团队服务](TEAMS.zh-CN.md) · [Privacy](../PRIVACY.md)
