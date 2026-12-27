# Prompt Lens 的产品选择与竞品调研

调研日期为 2026-12-27。检索覆盖 GitHub、GitLab、Gitee、Chrome 应用商店、Visual Studio Marketplace、Apple App Store、Product Hunt、社区讨论和产品官方文档。下表只收录有可核对页面、且直接影响产品选择的代表性样本。商店信息与产品页反映发布者的描述，没有逐一购买或实测。用户讨论只能说明有人提出需求，不能用于估算市场规模或付费意愿。

## 用户完成一次操作需要什么

| 参考产品或需求 | 可观察的做法 | Prompt Lens 的选择 |
| --- | --- | --- |
| [Codex Desktop 用户需求 #36753](https://github.com/openai/codex/issues/36753) | 希望保留代码、原始限制和撤销，并允许发送前审阅 | 按钮只处理当前草稿，原文可恢复，Studio 高亮新增说明 |
| [DSH 提示词优化器](https://github.com/zhang-jiazhi/dsh-prompt-optimizer) | 工具行切换模板，区分恢复与后续编辑 | 左键应用，右键选择，在编辑和焦点变化时主动清理恢复状态 |
| [Meowv/prompt](https://github.com/Meowv/prompt) | 依赖 Codex++ 与独立模型，可带对话 | 依赖 Windows 可访问性，不附加会话上下文，不要求密钥 |
| [CodexHost](https://github.com/BytePioneer-AI/codex-host/blob/main/docs/architecture/desktop-ui-extensions.md) | 有独立宿主扩展规范 | 保持独立辅助工具定位，避免把宿主专用扩展宣传成官方插件 |
| [PromptRefiner](https://github.com/sprawf/PromptRefiner) | 在 Windows 通过热键处理选中文本，支持不同模型 | 保留热键，只在识别到目标输入框时注册 |
| [PromptDC](https://promptdc.com/pricing) | 多入口和配置档，订阅或用户自备密钥 | 选择无需订阅的本机工具，收费对应定制交付 |
| [Prompt Optimizer for AI Chats](https://chromewebstore.google.com/detail/prompt-optimizer/gdcbodccfgjcmpgalklepecanaclmkab) | 区分改写、检查、保存和撤销 | 保留审阅步骤，默认不保存历史草稿 |
| [Prompt Optimizer Lite](https://marketplace.visualstudio.com/items?itemName=lab-overflow.prompt-optimizer-vscode-lite) | IDE 模型不可用时仍有本地模板 | 把无模型情况下可以复现的行为作为验收基线 |
| [PromptMan](https://apps.apple.com/us/app/promptman-ai-prompt-manager/id6769534386?mt=12) | 键盘优先的桌面模板选择 | 保留搜索和键盘操作，不宣称支持 macOS 悬浮窗 |

## 一套模板如何从个人走向团队

| 产品或讨论 | 参考点 | 实际决策 |
| --- | --- | --- |
| [linshenkx/prompt-optimizer](https://github.com/linshenkx/prompt-optimizer) | 模板、变量和效果对比 | 原文、代码及变量按原样保留，不展开用户自己的占位符 |
| [PromptMate](https://github.com/baoxinwen/PromptMate) | 分类搜索、变量与本地备份 | 以文件分发，保留一个可回退快照 |
| [Cue](https://apps.riyo.me/cue) | 本地库、搜索、备份、私有 Git | 管理员可将标准 JSON 纳入团队私有仓库和评审 |
| [LibreChat](https://www.librechat.ai/docs/user_guides/prompts) | 预览、版本和共享 | 先审阅后应用，单独选择是否激活 |
| [TeamAI](https://help.teamai.com/en/articles/9654131-how-to-create-custom-team-prompts-with-variables) | 团队级提示词和可复用变量 | 模板与示例输入分开交付，限制导出字段 |
| [TextExpander](https://textexpander.com/blog/ai-prompt-library-guide) | 区分使用者与维护者 | 客户负责分发和权限，本地工具不冒充集中权限管理 |
| [AIPRM](https://www.aiprm.com/pricing/) | 团队私有模板与列表 | 客户定制内容通过独立渠道交付 |
| [TypingMind Teams](https://custom.typingmind.com/pricing) | 按团队提供集中配置、角色和部署方案 | 目前提供逐用户试点和部署脚本，不承诺控制台、SSO 或多租户 |
| [PromptLayer](https://docs.promptlayer.com/features/prompt-registry/overview) 与 [Langfuse](https://langfuse.com/docs/prompt-management/overview) | 版本、发布标记、评审和回退 | 版本单调提升、摘要复核、变更预览、上一个快照 |
| [Promptfoo](https://www.promptfoo.dev/docs/intro/) 与 [PromptDesk](https://github.com/promptdesk/promptdesk) | 用测试集验证变动 | 提供本地用例验证模板拼接，模型回答需另行人工评估 |
| [prompts.chat](https://github.com/f/prompts.chat/blob/main/SELF-HOSTING.md) | 支持自托管与定制品牌 | 优先交付无需后端的模板包，避免引入账号系统 |
| [Prompt Library 的 Product Hunt 讨论](https://www.producthunt.com/products/prompt-library) | 用户询问快捷方式和团队共享 | 提供可分发的同一份模板文件，支持安装与便携模式 |

## 商业边界和验证标准

- 保留 [MIT](../LICENSE) 核心和公开示例。参考外部项目的产品行为，独立编写模板和代码。未打包第三方优化器的提示词库。[MIT 原文](https://opensource.org/license/mit)
- 公开入口只选择服务类别、场景、人数范围、部署方式和回复语言。客户案例、报价、联系方式、付款与成果使用约定在线下私下确认。请勿把 GitHub 公开 Issue 当作私信。
- [OpenAI 官方插件说明](https://learn.chatgpt.com/docs/plugins) 涵盖 skills、MCP 等能力。这里的按钮通过 Windows 辅助功能实现，依赖特定控件结构，需要按客户端版本复测。
- 有[同名近似工具](https://promptlens.sh/)。将 VELIR5 与项目关联以便识别，商标与域名应在目标市场单独查核。本调研没有确认商标可注册性。
- 当前免费发行物未做代码签名。遇到组织签名要求时，应按[微软签名选项](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)规划证书和分发，不能用摘要代替发布者认证。

商业试点应记录每次改写是否保留事实、是否引入额外限制、是否需要人工返工、版本回退是否成功。先在相同的脱敏案例和同一模型上对比原文与模板结果，再决定是否扩大部署。不要用本项目的单元测试次数宣传模型效果。
