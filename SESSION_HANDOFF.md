# SESSION HANDOFF - OpenClaw WeCom 插件维护

> 最后更新：2026-12-11（3.0.0-30）
>
> 本文件只保留当前可执行信息。早期版本流水账、已经关闭的排查过程和旧测试数字不再重复；需要历史细节时查看 git log 与 changelog。

## 0. 先读结论

- 当前发布版本 **3.0.0-30**：给发往自定义 Claude Messages 接口的请求带上 `metadata.user_id`，修复经 New API → sub2api 中转时缓存命中率低（见 2.-30）。版本号按维护者要求从 19 跳到 30，20–29 不使用。已打 tag、已打包，由维护者人工部署。
- 上一版 **3.0.0-19**：官方 2026.10.30 在线表格技能 + Windows 适配（见 2.-19），运行代码与 3.0.0-18 相同。已打 tag、已打包，由维护者人工部署。
- 上一版 **3.0.0-18**：未配置 `welcomeText` 的账号收到 `enter_chat` 时不再跑 agent 轮次（见 2.-18）。已打 tag、已打包，由维护者人工部署。
- 上一版 **3.0.0-17**：对抗式检查后的 8 项稳定性 / 速度修复（见 2.-17）。已打 tag、已打包，**生产未部署**，现网保持原样。
- 上一版 **3.0.0-16**：修复气泡偶发变成「已收到新消息，合并思考」后再无回复（企微系统事件帧抢占用户回合，见 2.-16）。已打 tag、已打包，未部署。
- 上一版 **3.0.0-15**：生产 OpenClaw 在 9.7 上问题较多，**已回退到 2026.7.1-2，此后只支持这一个版本**，其他版本不考虑兼容。本版撤掉 9.x 专用代码，做了一轮对抗式检查与性能、稳定性提升，并对照官方补齐多附件、附件下载失败降级等（见 2.-15）。`3.0.0-14` 只是发给维护者的验收候选包，未打 tag、未发布，内容全部并入 3.0.0-15。
- 上一版 **3.0.0-13**：曾把生产升级到 2026.9.7（见 2.-13，已作废，仅留作 9.x 资料）。
- 上一版 **3.0.0-12**：主动出口（`message` 工具、cron announce）支持模板卡片，不再把卡片 JSON 当 markdown 发出（见 2.-12），现网验收通过。
- 上一版 **3.0.0-11**（同版本号重新发布，tag 已移动）：现网 3.0.0-10 两条反馈的修复（「新指令冲突」通知只在核心确有活跃 run 时发出、空正文仅思考的 final 改发「本轮没有生成正文回复」、通知类 final 不再追加标记，见 2.-11）+ 对 3.0.0-7 至 -10 的审核跟进（见 2.-10）。生产 OpenClaw 为 `2026.7.1-2`，现网在 3.0.0-10；-11 待部署验收。
- 3.0.0-5、3.0.0-v1、3.0.0-v2 均已取代或撤回，相关 tag 已删除，不要安装；历史说明保留在 changelog 文件中。
- **2026-09-05 的 v3.0.0 事故（改架构前必读）**：Codex 按「同步上游」把整棵树换成上游 `v3.0.0`（腾讯官方插件的重建），我核对后以 `3.0.0-v1` 发布；现网（2026.7.1-2，四账号嵌套 `bot`/`agent`，顶层遗留 `mediaMaxMb`/`streaming`）被新 schema 拒绝启动，`3.0.0-v2` 放宽 schema 也装不上——`plugins install` 启动时先用已装的 v1 校验配置。用户决定回退，**只手动合并 v3 的精华，不整树替换**。三个候选 tag 已删除，包不要装。教训写在 changelog/v3.0.0-5.md 第一、三节：未知配置键不得阻止启动；上游 v3 是重建，不是可 merge 的增量；发版前必须用生产配置形状自检（`src/config/production-shape.test.ts`）。
- 上游 `YanHaidao/wecom` 与官方 `WecomTeam/wecom-openclaw-plugin` 的对账基线：官方 HEAD `3b1cbe3`（2026.8.17）此后无新提交；`npm run upstream:check` 可随时复核（只读 `official` 远端）。
- 兼容目标：**只有 OpenClaw 2026.7.1-2**（生产、devDependency 基线）。`npm run compat:check` 无参数时只跑这一个版本，评估升级时再显式传版本。真实分发器用例需要 Node ≥ 22.22.3（22.22.2 内置的 SQLite 会被 OpenClaw 拒绝）。发布验证记录见 changelog/v3.0.0-15.md；高负载时使用单 worker。
- 2.7.260-26 之后、随 3.0.0-5 一起发布的两个修复：
  - 5bcbd05 **运行时上下文围栏**：两条线的核心都把 `<<<BEGIN_OPENCLAW_INTERNAL_CONTEXT>>>…<<<END_OPENCLAW_INTERNAL_CONTEXT>>>` 作为 display:false 的载体消息喂给模型——模型看见它是设计使然，8.2 只是把头部指令写严了。插件侧两处缺口：①过程步骤（CLI 后端 commentary）与推理由核心**原样**转来，模型复述该块时会进气泡 / 推送 / 思考块；②三条入站车道的用户文本未转义，独占成行的围栏块会被核心 `resolveRuntimeContextPromptParts` 提取为可信上下文（伪造）。修在 `src/shared/internal-runtime-context.ts`：入站转义成核心自己用的 `[[OPENCLAW_INTERNAL_CONTEXT_BEGIN]]` 形态，出站 preamble / reasoning 剥围栏块；final 与 block 核心已净化，不重复。
  - c39ace2 **compat 工作区移出仓库树**（`~/.cache/wecom-openclaw-compat/`）：原先放在仓库内时 TypeScript 沿祖先 node_modules 找到钉住的 7.1-2 声明，8.2 缺 .d.ts 的子路径实际按 7.1-2 类型检查——2.7.260-26 汇报的「8.2 typecheck PASS」在 `file-access-runtime` 这一个子路径上不严谨（运行时验证不受影响，两版签名相同）。移出后复验：0 错误、0 次回落到仓库 node_modules。
- 2.7.260-26 收口四件事（详见 changelog/v2.7.260-26.md）：
  - **长任务结尾的假状态**有两条独立机制：推送车道把时钟押在答案正文上（现场 12m24s 是死亡时刻 + N×60s 网格的指纹）；一次 ACK 丢失后 final 改走推送而冻结气泡永不 finish。前者改为带正文的推送不缀钟，后者在答案推送落地后补一帧去钟的 best-effort finish。收尾推送只发「（回复完毕）」。
  - **8.x 兼容**：根入口与约 55 个子路径被删、`loadConfig` 删除、`assertLocalMediaAllowed` 私有化、`useAccessGroups` 删除、`agents.entries` 成为名册正典（`agents.list` 只是只读投影）、真实分发器要求 SQLite 迁移——全部改成两条线共有的接口。8.x 上操作侧必须放行 `plugins.entries.wecom.hooks.allowConversationAccess=true`（向导已自动写入；7.x 该钩子不受此闩）。
  - **Bot WS 提速**：死窗后正文按 20 秒推送；气泡帧与冻结阈值从 3500/3000 抬到 5000 字（B2 门禁字面量同步改，属有意识的决定）。
  - **Agent API 车道**：移植上游字节切分与 1100ms 节流；不影响 Bot WS。
- 2.7.260-25 收口两处真机反馈：
  - **同一份答案发两遍，并漏出本地路径**。根因在 OpenClaw 核心：block 走 `createBlockReplyDeliveryHandler` 的 `extractMediaDirectives: false`（`MEDIA:` 原样保留），final 走 `splitMediaFromOutput`（剥指令**且把所有空行压掉**）。插件按字节比对判成两段不同文字后拼接。修两层：摄入边界剥指令（`stripMediaDirectives`），比对处改用核心那三条替换本身（`respaceLikeCore`）。**第二层是根治**——复刻上游解析器必输，只要还依赖字节相等，任何规则猜错都等于重发整份答案。
  - **「长任务处理中，请勿打断」早了三分钟**。流窗口早死时 gate override 把推送车道首格拉到 5 分钟，而该车道把措辞写死不看时钟。现让 `formatElapsedStatus` 按 `elapsedMs` 自选前缀，取消所有调用点跟 8 分钟阈值唱反调的能力。现场描述的「2 分钟」版本未复现且可证明出不来（下一格恒 ≥ 开始 + 5 分钟）。
- 2.7.260-23 修一处真机反馈：**企微流窗口关闭后，模型产出的东西全部被丢弃**。推送车道原本写死「Reasoning stays out」——气泡活着时是分工，气泡一死（约 6 分钟）就成了丢弃，只思考不出正文的回合从此完全静音。现让推送车道携带思考窗口。探针复现见 changelog；先复现再改，改完同一探针验证。
- 2.7.260-22 收口两处真机反馈：
  - **长任务超时只报「LLM request failed.」**：OpenClaw embedded run 命中自身 600 秒上限（agents.defaults.timeoutSeconds）后连发两条 final，第二条点名了该配置项，却被 markFinalDelivered 当作重复投递丢弃（日志 `[wecom-b3] final-skip second-distinct`）。现改为：已投递的是错误通知时放行后续 final，已投递的是正常答案时行为不变。
  - 卡片点选提交后，agent 只收到 `[event:template_card_event]` 占位串，只能回一句「已收到某某事件」，提问的人拿不到选择结果。现把回调渲染成含卡片标题与选项原文的可读文本（`describeTemplateCardEvent`），并用发卡缓存把 option_id 还原成用户看到的文字。
- 2.7.260-21 有两块内容：
  - **对抗式评审**：上一轮候选声称修好两个问题，逐条复现后两个都没修好，第二个还引入内容丢失；三项均已修复（详见第 2.0 节）。
  - **官方功能对齐**：补齐模板卡片出站能力、deferred 回合不再宣称完成、入站附件超限给出可操作提示。
- 当前媒体修复验证：全量 66 个文件、865/865 测试通过；媒体/回复高风险 303 个测试通过；typecheck、build、dist、B1、B2、B3、diff check 全部通过。发布门禁结果见第 7 节；3.0.0-8 的双版本 862 个用例属于历史验证。
- goal.md 已删除：待办清单全部完成，仍然开放的缺口与明确不做的两项都并入本文件第 5 节，官方对账结论并入第 8 节。

## 1. Git 与发布边界

### 当前 Git 状态

- 发布分支：main。3.0.0-15 由开发分支 `claude/determined-volta-4z4i1m`（从 3.0.0-13 的 main 重建）按提交合入；3.0.0-13 同样按提交合入；3.0.0-12 = `00dd962` 功能提交 + `e38d2fd` 发版提交。
- 3.0.0-11 的内容提交：`e728924`（空流收尾改收「（回复完毕）」）、`506f71a`（测试修正）、`eaa2d5d`（审核文档）、`744f1bb`（首次发版提交）、`d7446ac`（现网通知修复，见 2.-11）；重新发版提交见 tag `released/3.0.0-11`（已从 744f1bb 移动）。
- 发布节点以 `released/3.0.0-15` 为准；上一个已发布节点为 `released/3.0.0-13`（`bf2de2e`），再上一个为 `released/3.0.0-12`（`e38d2fd`）；没有 `released/3.0.0-14`。注意：云端会话推不了 tag，`released/3.0.0-12`、`-13`、`-15` 需在本地打并推送。历史上 main 经过 v3.0.0 整树替换再回退，`git log` 里能看到这段往返。
- 维护远端：fork = git@github.com:liny90626/wecom.git
- 上游远端：origin = https://github.com/YanHaidao/wecom.git（v3.0.0 = 官方插件重建，见第 8 节）；官方远端：official = https://github.com/WecomTeam/wecom-openclaw-plugin.git，push URL 为 DISABLED，只供 `npm run upstream:check`
- 允许推送的目标只有 fork；禁止向 origin 推送。
- 2.7.260-26 涉及的文件：
  - src/transport/bot-ws/reply.ts / reply.test.ts / gateway-sim.test.ts / long-task-progress.test.ts / media.ts / media.test.ts
  - src/app/index.ts、src/runtime.ts（getWecomRuntimeConfig）、src/dynamic-agent.ts（+ dynamic-agent.roster.test.ts 新增）、src/shared/command-auth.ts、src/onboarding.ts / onboarding.test.ts
  - src/shared/byte-chunking.ts、src/shared/send-pacing.ts（+ 测试，上游原文）、src/types/constants.ts、src/monitor/limits.ts、Agent 车道四个发送点、src/outbound.ts
  - 53 个文件只改 openclaw import 路径；src/openclaw-sdk-imports.test.ts（新增守卫）
  - scripts/check-openclaw-compat.mjs（新增）、scripts/patch-wecom-long-message.mjs（门禁字面量 3_000 → 5_000）
  - src/runtime/reply-orchestrator.test.ts（独立临时状态目录、8.x 兜底契约）、mcp 两个测试的 runtime 替身
  - package.json、src/version.ts、.gitignore、README.md、changelog/、本文件
- 3.0.0-5 已包含的历史修复文件：
  - src/shared/internal-runtime-context.ts / .test.ts（新增）；src/transport/bot-ws/inbound.ts、src/capability/bot/stream-orchestrator.ts、src/agent/handler.ts 各一处入站转义；src/runtime/reply-orchestrator.ts 两处出站剥离；inbound.test.ts、reply-orchestrator.test.ts 新增用例
  - scripts/check-openclaw-compat.mjs（缓存目录移出仓库）、.gitignore、README.md、本文件

### 发布状态

- 当前版本号 `3.0.0-30`，包文件为 `yanhaidao-wecom-3.0.0-30.tgz`（指纹见第 7 节），tag `released/3.0.0-30` 已推送 fork，待人工部署。上一版 `3.0.0-19`、`3.0.0-18`、`3.0.0-17`、`3.0.0-16`、`3.0.0-15`（tag 已推送）。上一版 `3.0.0-12` 的包与现网验收包逐字节一致（SHA-256 `9a247864…deea4`）。
- `released/3.0.0-6` 至 `released/3.0.0-11` 已推送 fork；`released/3.0.0-12`、`-13`、`-15` 需在本地打 tag 推送（云端会话无权推 tag）；`3.0.0-14` 不打 tag。
- `released/3.0.0-5`、`released/3.0.0-v1`、`released/3.0.0-v2` 已从本地与 fork 删除。
- 版本规则：`3.0.0-<构建号>`，构建号递增（2026-12-11 起从 30 继续，20–29 跳过）；tag `released/<版本>`；只推 fork。
- origin 停在 `133773f`（上游 v3.0.0，2026-09-05 对账，见第 8 节），无本仓库的 tag；始终只读，从未推送。

## 2. 当前候选改动

### 2.-30 上游会话粘性：metadata.user_id（3.0.0-30）

现象：经 New API → sub2api 中转 Claude，同一用户 5 分钟内连续提问也命不中提示缓存。生产 session：`dmScope: per-channel-peer`、idle 1440 分钟；9 个机器人各对应一个 agent，OpenClaw 会话本身是粘性的。

根因：sub2api（`gateway_service.go` 的 `GenerateSessionHash`）优先用 `metadata.user_id` 中的 `session_id` 粘账号，没有时对带 `cache_control` 的消息做哈希；OpenClaw 7.1-2 从不发 `metadata.user_id`（`provider-stream-*.js` 只在 `options.metadata.user_id` 存在时写入，无配置项），且缓存标记每轮打在最新一条用户消息上，所以每轮哈希都不同、可能换账号。New API 最新版原样转发 `metadata`。

修复：`src/capability/session-affinity/`。对 `models.providers` 中 `api`（或任一模型的 `api`）为 `anthropic-messages`、且 `resolveOwningPluginIdsForProvider` 查不到所有者的 provider，`registerProvider({ id, label, auth: [], wrapStreamFn })`；包装函数在 `model.api` 为 `anthropic-messages` 且有 `options.sessionId` 时设置 `options.metadata.user_id = {"device_id":<固定 sha256>,"account_uuid":"","session_id":<sessionId>}`，已有 `user_id` 不覆盖。开关 `channels.wecom.upstreamSessionAffinity`，默认开启（维护者选定），作用于整个网关。新增 SDK 子路径 `openclaw/plugin-sdk/provider-catalog-runtime`（7.1-2 与 9.1 都导出）。

注意：注册同 id provider 后，该 provider 的其他运行时钩子也会查到本插件，但本插件只实现 `wrapStreamFn`，端到端对比请求体未见差异。每个插件加载面都会注册一次，所以启动日志 `[wecom] upstream session affinity: …` 可能出现多次。

### 2.-19 官方 2026.10.30 评估与合并（3.0.0-19）

2026-12-10 对账：git `3b1cbe3..2b8c84e`（1 个提交）与 npm `2026.9.15..2026.10.30` 的 dist、技能逐项比对。

**合并**：`skills/wecomcli-sheet` 整体换成官方 10.30 版（19 个文件）。从 5 个接口扩到 63 条命令：样式、边框、行列与区域操作、条件格式、筛选、数据验证、保护区域、查找替换、版本回滚、浮动图片、公式试算、本地表格处理。

**为什么锁定的 `@wecom/cli` 1.2.0 能用**：命令目录由企微服务端下发并缓存（`cache/catalog.json`、`service_*.json`），不随 CLI 版本走。1.2.0 与 1.3.4 各自拉到的目录逐字节相同；技能里 63 条 `sheet` 命令全部存在；可解析的 JSON 示例逐个按线上请求 schema 校验通过。上传用的 `x-wecom-file-upload` / `x-wecom-octet-stream` 1.2.0 已支持。CLI 继续锁 1.2.0（1.3 沙箱问题见第 8 节，未变）。

**对官方原文的适配（下次同步不要覆盖）**：
- `.xls` 转换：官方写 `wecom-cli parser office convert`，该命令在 1.2.0 / 1.3.4 都不存在，改为 LibreOffice 命令行转换。
- `table style update` 去掉 `filter_button`：线上 schema 只有 `add` 接受它，且 `additionalProperties: false`。
- `scripts/recalc.py`：官方版在 Windows 必崩（`socket.AF_UNIX` 不存在）；补 Windows 宏目录（`%APPDATA%`）、默认安装目录查找、整个进程树的超时；没装 soffice 且首次运行时返回 JSON 错误而不是 traceback。
- `scripts/collect.py`、`recalc.py`：stdout 固定 UTF-8。Windows 管道默认 GBK，表格里有 emoji 就会抛 `UnicodeEncodeError`。7.1-2 的 exec 输出解码先试 UTF-8，兼容。
- 命令写 `python`（Windows 通常没有 `python3`），并注明 Linux / macOS 的替代。

**不合并**：
- dist 的 `config.current()` / `mutateConfigFile` 兼容层：本 fork 早已用 `getWecomRuntimeConfig()`；`logoutAccount` 本 fork 没有。
- `wecomcli-doc`：官方这次的改动 9.15 就有，本 fork 已移植且修了官方的错误路径。
- `wecomcli-smartsheet` / `wecomcli-disk`：只是示例脱敏；smartsheet 还引用了包里不存在的 `smart-sheet-file-download.md`，并把 `wwgroup` 改成与其余文档不一致的 `ww_group`。
- wecom-cli 仓库里更新的日程 / 会议技能（2026-10-27）：官方插件尚未发布，等它进插件包再评估。

**依赖与代价**：生产机需 Python + `openpyxl`（已确认）；本地数据分析另需 `pandas`，公式重算和 `.xls` 转换另需 LibreOffice，缺了只影响对应功能。官方新建流程改为「导入后再用接口设样式并回读」，比 9.15 的「本地设好样式再导入」多若干次 CLI 调用，新建表格会变慢。

**已验证**：候选包在 7.1-2 隔离目录安装、`config validate`、`plugins inspect`（loaded）、`channels list` 四账号、`skills info wecomcli-sheet`（Ready）通过。发版时的全量验证见第 7 节「3.0.0-19 发布验证」。

**未验证**：没有真实企微凭据，未实际调用新接口，机器人是否对这些接口都有权限需现场确认；LibreOffice 重算只用桩程序模拟了 Linux / Windows 两条分支。

### 2.-18 enter_chat 不触发推理（3.0.0-18）

- **现象**（现场报告，2026-12-09 至 12-10）：用户每天首次打开聊天，`[event:enter_chat]` 跑一轮 agent，deepseek-flash 常返回空 → 重试 → 降级 sonnet-5-5 → 会话模型偏移。
- **更正**：2.-17 写的「生产配了 `welcomeText`」不成立，现场 9 个账号都没配。
- **修复**（`src/transport/bot-ws/sdk-adapter.ts` `dispatchEvent`）：`inboundKind === "welcome"` 且 `welcomeText?.trim()` 为空时记 `[wecom-b3] welcome-skipped` 并返回。有欢迎语时仍走原来的静态直发，同样不进 agent。因此 `welcome` 现在不会再到达 dispatcher；`dispatcher.ts` 的 `isSystemInbound` 仍为 `auth_change_event` 所需，保留。
- **不要改回**：`enter_chat` 留在 `DISPATCHABLE_EVENT_TYPES`，它是静态欢迎语的入口。
- 官方 `2b8c84e` / npm `2026.10.30` 的评估与合并见 2.-19。

### 2.-17 对抗式检查：稳定性与速度（3.0.0-17）

2026-10-18。三个仓库都没有新提交：fork 与本地 main 一致；origin 仍是 `133773f`；官方 git `3b1cbe3`、npm `2026.9.15`；`@wecom/aibot-node-sdk` 1.0.7；`@wecom/cli` 最新 1.3.4（继续锁 1.2.0）；OpenClaw extended-stable `2026.9.33`（不跟进，只支持 7.1-2）。

三路只读审查（Bot WS 回复链路 / 入站与媒体 / CLI·MCP·Agent API·运行时）后，逐项读代码核实，修了 8 项。每项都有「去掉修复即失败」的用例（已逐项回退源码验证）：

1. **WS 重启 10 次后永久放弃**（`src/capability/bot/service.ts`）：断网约 55 分钟以上（SDK 自身 10 次 + 插件 10 次退避）后该账号 Bot WS 一直不回来，agent 回调让账号看起来仍活着，没人重启。现在去掉次数上限，延迟仍封顶 5 分钟，一直重试。
2. **节流窗口内的正文块要等下一个事件才显示**（`reply.ts` `armBlockPreviewTrailingEdge`）：200/600 分块下块间隔常小于 1.5 s，工具调用前的最后一段被节流丢掉，往往拖到 final 才出现。现在窗口一关就补画一帧（同时只有一个定时器、取触发时的 accumulatedText、`settleStream` 清理；冻结后不走这条）。
3. **入站媒体内存**：`readResponseBodyAsBuffer` 的 `Buffer.from` 逐块复制去掉（峰值 3N → 2N）；解密 `final()` 为空时不再 concat；`!res.ok` 时先 `res.body.cancel()` 释放连接。
4. **大小上限边界**：加密体比文件多最多 32 字节 PKCS#7 填充，原先按文件上限限制加密体，恰好在上限的文件被判超限。现按 `maxBytes + 32` 下载、解密后按文件大小精确判断（与 webhook 车道一致）。
5. **首个附件下载不受中止信号控制**：其余附件早就传了 `abortSignal`，首个没有，被接管或准备超时后还会在后台下 45 s。现在非预取路径也传信号（预取仍按 60 s TTL 自行结束）。
6. **Agent API token 失效后最多两小时全部失败**（`src/transport/agent-api/core.ts`）：缓存键不含 secret，也没人处理 40001/40014/42001。现在缓存键带 secret 指纹；`withFreshAccessToken` 遇到这三个码丢弃 token、重取后重发一次（这三个码说明请求没被执行，重发安全）。`sendText` / `sendMedia` / `uploadMedia` / doc / calendar 都走它。上游企业 token（`getUpstreamAccessToken`）未改。
7. **doc / calendar 盲目重试写操作**：所有错误都重试 3 次（含超时、业务错误码），超时但服务端已执行的 `create_doc`、`schedule/add` 会建出 2~3 份。现在不再盲重试，只有 token 被拒才重发一次。代价：读接口的瞬时网络错误不再自动重试，由模型重新调用。
8. **系统事件帧中止无人认领的 run**（`dispatcher.ts`）：2.-16 的守卫只看 pending 的 Bot WS 回合；deferred continuation、cron、announce 这类 run 没有 pending 记录，`auth_change_event` 仍会走预派发 drain 把它中止。现在系统帧遇到会话里有活跃 run 时直接跳过（同一日志 `system-inbound-skipped`，带 `activeRunSessionId`）。

另：`[wecom-runtime] session …` 日志只在 running / owner / connected / authenticated / lastError 变化时写（原先每个 block 投递、每条入站都写一行同步日志）；状态上报 `emitStatus` 照旧每次都发。

**核实后未改**（风险低或依赖配置，留作记录）：
- 一轮最多 8 个附件、每个按完整 `mediaMaxMb`（默认 80 MB）下载，全部下完才逐个保存，没有整轮预算（webhook 车道有）。
- `Content-Length` 已超限时仍先下到上限才拒；未核实企微 CDN 是否返回该头。
- 不同 peer 共用一个 sessionKey（如 `session.dmScope="main"`）时，B 的消息会中止 A 的 run 而 A 的气泡不被接管。生产若每个 peer 独立会话则不适用。
- 适配器 `stop()` 时丢弃 1 秒合并窗口里的媒体帧，气泡停在「正在思考中」；只在重连失败替换适配器时发生。
- 系统帧在用户回合结束、final 推送重试尚未完成的窗口里到达，仍会经 `activate` 取消剩余分片重试。自 3.0.0-18 起 `enter_chat` 不再进 dispatcher，只剩 `auth_change_event` 可能触发。
- `markExternalActivity` 缺 `isEvent` 守卫（卡片事件回合上会空转一个 3 秒轮询直到 settle）。
- Agent 媒体上传 / 下载固定 15 s 超时、不读 `media.downloadTimeoutMs`；长回复某一段失败后仍继续发后续段；网关 stop 等待凭据预热；MCP 地址缓存对 HTTP 401/403 不失效；webhook 车道多附件串行下载。

验证：见第 7 节「3.0.0-17 发布验证」。

### 2.-16 系统事件帧抢占用户回合（3.0.0-16）

- **现象**：气泡变成「已收到新消息，合并思考。✅」后再无回复，用户并未连发消息；升级以来 3 次，现场日志未保留。
- **根因**（代码路径复现，非日志对证）：`enter_chat`（inboundKind `welcome`）与 `auth_change_event`（`event`）和用户消息共用 peer，进入 `dispatchInboundEvent` 后：用户回合未派发时按 pending 路径 supersede；已派发时 `drainLingeringOpenClawRunBeforeDispatch` 中止其 run，`claimPeerHandoff` → `registerActiveBotWsReplyHandle` 以写死的 `new-inbound` 通知旧 handle。`canAdoptSupersededPendingInbound` 对这两类 kind 返回 false，用户内容不并入；welcome 回合的回复走 `replyWelcome`，受企微 5 秒限制。
- **修复**（`src/runtime/dispatcher.ts`）：`isSystemInbound(event)` 且 peer 上有非系统的 pending 回合时直接返回（先 `unregisterTransportRetire`、`markReplyDispatchSettled`），日志 `[wecom-b3] system-inbound-skipped`。前驱内容未被并入（`previousPendingDropped`）时，`claimPeerHandoff` 在调用 `registerActiveBotWsReplyHandle` 之前先以 `new-inbound-unmerged` 通知旧 handle（handle 只认第一次收到的原因）。`src/app/index.ts` 里写死的 `reason: "new-inbound"` 是 B3 门禁匹配的字面量，不要改。未合并文案改为「已收到新消息，本条未处理完，如仍需要请重新发送。」。
- **不要改回**：系统事件帧永远不能中止用户回合；`template-card-event` 是用户操作，仍可接管。
- **排查入口**：再出现时在日志里找同一 peer、同一时刻的 `[wecom-ws] frame … cmd=aibot_event_callback` 与 `system-inbound-skipped` / `superseded … reason=`。若没有事件帧而仍出现「合并思考」，说明还有别的接管来源，需保留该时段完整日志。
- 当时未改的「未配置 `welcomeText` 时 `enter_chat` 仍跑一轮 agent」已在 3.0.0-18 修复（见 2.-18）。

### 2.-15 对照官方补齐与回归复查（3.0.0-15）

- **多附件**（`src/runtime/session-manager.ts`）：最多 8 个附件并行下载，首个仍走 `normalizeFirstAttachment`（可命中预取），其余走 `mediaService.downloadAttachment(event, attachment, abortSignal)`；多于 1 个时才传 `MediaPaths` / `MediaUrls` / `MediaTypes`，单附件上下文与原来一致。合并顶替时上一条的附件排在后面，若它被预取过会重新下载一次（只浪费带宽，未处理）。
- **下载失败降级**：中止、或**首个**附件超限时仍结束本轮（超限提示原样展示）；其他失败只记 `[wecom-media] inbound-attachment-failed` 日志，并在正文后附「[附件读取失败]」/「[N 个附件读取失败]」。加密下载超时 = `min(resolveWecomMediaDownloadTimeoutMs, 45s)`：注意它会回落到 `network.timeoutMs`，45 秒上限是为了不撞 dispatcher 的 60 秒准备超时，不要去掉。
- **正文**：Bot WS 调 `buildInboundBody(msg, { omitMediaUrls: true })`，不再写加密 URL；webhook 车道调用不变。
- **auth_change_event**：`inbound.ts` 的 `describeAuthChangeEvent` 生成权限说明与操作指引（措辞取自官方）。
- **状态**：同一次顶号只记一次 ws-kicked（`disconnected_event` 帧记，随后 "New connection" 断线不再重复记）；入口丢弃重复送达只写审计日志，不设 lastError。
- **首段门槛**（`reply-orchestrator.ts` `withBotWsBlockStreamingDefaults`）：Bot WS 回复传给核心的 cfg 在 `agents.defaults.blockStreamingChunk` 的 `minChars` / `maxChars` 未配置时补 200 / 600（核心默认 800 / 1200；webhook 车道的 120 / 360 / 按句只在 `stream-orchestrator` 生效，不要误以为 Bot WS 也用它；不要再调小或改按句：气泡用换行拼接 block，块越碎正文中间的换行越多；7.1-2 只从 `agents.defaults` 读分块配置，没有按渠道的入口）。已配置就原样传入。维护者确认生产未配置这一项。
- **官方有、我们不跟进**：Bot WS 的 dmPolicy / groupPolicy / 配对（生产依赖 Bot WS 不校验发送者，照搬会拦掉现有用户；`channel.ts` 状态里报告的 `dmPolicy: "pairing"` 对 Bot WS 并不生效）；鉴权失败不重试、被顶号后挂起账号；reqid 持久化、会话排队。

### 2.-14 回退 7.1-2、对抗式检查与性能稳定性（3.0.0-15 的前半部分；-14 为未发布候选）

- **回退**：生产回到 7.1-2。2.-13 里只有 9.x 才走到的代码（`deferredToActiveRun` 分支、附件 `media` 字段、测试共用状态目录）已删除；`temp-path` 与 doc/sheet 技能移植保留。devDependency 锁回 7.1-2，compat:check 默认只跑它。
- **去重存储**（`src/store/memory-store.ts`）：消息 id 只保留 30 分钟（按到达顺序清理，键不会被重复写入）；从未被读取的 replyContexts / deliveryTasks 已删除。适配层在创建回复句柄**之前**用 `store.hasSeenInbound` 丢弃重复帧：媒体帧在分发前就会打开占位气泡，之前被分发器判为重复后，这个句柄永远不会结束，会一直推「长任务处理中」。改适配层前务必保留这个顺序。
- **报错文案**（`reply.ts` fail()）：只有 `WecomInboundMediaTooLargeError` 原样展示，其他错误一律显示 `REPLY_FAIL_NOTICE_TEXT`，原始错误写入 `[wecom-reply] fail` 日志。
- **最终回复与在途正文推送**：final 在入口处等待 `previewExpiredNoticeTask`（只有带正文的推送才会设置），等完再进入各种「已被顶替」判断。不要给这个等待加超时上限：每段发送本身已有超时，而多段推送在 ACK 很慢时会超出任何单次超时（已用 6 秒 ACK 复现重复）。
- **WS 放弃重连**：`reportTransportFatal` / `onTransportFatal` 是可重复触发的监听器。`WecomBotCapabilityService` 收到后只替换 WS 适配器：5 秒起翻倍，上限 5 分钟，最多 10 次，稳定运行 10 分钟后重新计数。**不要让整个账号任务退出**：生产账号同时配有 agent 回调，那样会反复把健康的 agent 回调一起拉下线（对抗式复审发现）。
- **顶号**：SDK 不重连，但 OpenClaw 健康检查（默认开启，每 5 分钟一次）会重启账号。同一 botId 被两处同时使用时，双方会轮流把对方顶下线。
- **性能**：思考片段（`kind=block && isReasoning`）不写日志、不刷状态，其余投递只写一行 `deliver-done`；媒体帧进入 1 秒合并窗口时就调用 `mediaService.prefetchFirstAttachment` 开始下载（key 为账号 + URL，只取用一次，60 秒后释放）。
- **待维护者决定**：（分块阈值已在 3.0.0-15 定为 Bot WS 未配置时 200 / 600）建议在 OpenClaw 配置里设 `media.ttlHours`（插件自己的 `media.retentionHours` 等配置项没有任何代码读取）；agent 回调的 context-store 每条同步写入、重启后从不读回（只影响上下游企业场景），未改。

### 2.-13 生产升级 OpenClaw 2026.9.7（3.0.0-13，已作废：生产已回退 7.1-2，9.x 专用代码在 3.0.0-15 删除）

- **`onTurnAdopted` 在 9.7 被删除**（类型与运行时都是 0 处引用）。9.7 改在分发结果上报 `deferredToActiveRun: "steer"|"followup"`，且这时不设 `noVisibleReplyFallbackEligible`。旧代码会落到无标记零结果分支：重发同一条消息，再推「没有被处理 / 任务冲突」。现在 `reply-orchestrator.ts` 在无标记分支先判 `deferredToActiveRun` 并发「已并入」。**`deliberateSilentTerminalReply` 不要拿来当受理证据**：群聊 `silentReply.group="allow"` 时，被拒的消息（admission skipped/active-run）也会标成 silent。我们传的其他回复回调在 9.7 运行时仍被调用（已逐个核对）。
- **不要传 `turnAdoptionLifecycle`**（官方社区 PR #188）。在 9.7，只要带上它，`dispatch-from-config` 对忙碌的会话就返回 ready，把新消息 steer 进旧任务或排到后面，这与本 fork「新消息接管」（drainLingeringOpenClawRunBeforeDispatch）相反。
- **SDK 弃用**：`infra-runtime` 在 2026-10-01 后待删除，已改用 `temp-path`；附件改为旧 `Media*` 字段与 `media` 同时发送（9.7 按位置合并，已实测不重复）。我们其余子路径都是迁移指南推荐的目标。
- **9.7 测试注意**：核心在进程内缓存第一次打开的状态库，之后改 `OPENCLAW_STATE_DIR` 不生效。真实分发器用例要按文件共用一个状态目录，不要每个用例新建再删除。
- **Windows DataCloneError（核心 bug）**：`cloneEnvWithPlatformSemantics` 在 win32 返回 Proxy，9.7 新增的回复准入（`loadSessionEntryForAdmission` → `withSessionStoreTarget` → worker `postMessage`）把它原样跨线程传递。无插件代码也能复现：伪造 `process.platform = "win32"` 后调一次 `dispatchReplyWithBufferedBlockDispatcher`。插件侧没有字段可改。
- 已知但不处理：steer 被核心中止（转录未确认）时，结果仍带 `deferredToActiveRun: "steer"`，用户会看到「已并入」，实际消息被丢弃（7.1 同样如此）。

### 2.-12 主动出口发模板卡片（3.0.0-12）

答疑回访需要 agent 主动推评分卡片。现网：回复轮里输出卡片代码块能收到卡片，主动发起（定时提醒、`message` 工具）收到裸 JSON。根因在插件：卡片抽取只接在 `reply.ts` 的 final 收尾，主动出口 `wecomOutbound.sendText` 整段按 markdown 发。企微侧无障碍——回复轮发卡本来就用 `aibot_send_msg` 主动推送命令。

- 改法：`sendText` 仅当正文含卡片代码块时读开关 `bot.proactiveTemplateCards`（默认开）并调 `planProactiveTemplateCards`（parser.ts，复用 `extractTemplateCards` + `missingCoreFields`，坏卡片整条抛错）；卡片作为 `cards` 参数交给已有的 `sendTextViaBotWs`，在同一套路由与连接检查之后先推卡片、再发剩余正文。推送句柄新增可选 `sendTemplateCard`（sdk-adapter.ts：带 chat_type、成功后入卡片缓存、把 SDK 以原始回执帧 reject 的错误转成 `errcode=… errmsg=…`）。非 Bot WS / 上下游目标一律抛错不降级。`messageId` = `bot-ws-card-<task_id>`。不含卡片的消息路径逐行不变；回复轮发卡只把消息体构造抽成共用的 `buildTemplateCardMessageBody`。
- 现网首轮验收失败的原因是**围栏丢失**，不是代码：验证指令经企微窗口转发时 ```json 被客户端渲染掉，agent 发出的是裸 JSON（`textLen=302`，带围栏约 313，且没有「代码（json）：」改写痕迹）。按文字描述围栏重发后验收通过。是否放宽到识别裸 JSON 对象未做，需用户决定。
- 已知限制：核心 20480 字节预分片可能切开超长正文里的卡片块；卡片缓存仍只在进程内，重启后旧卡片不变「已提交」、可重复提交，台账按 task_id + 用户去重；卡片已发、正文失败且核心重试时会以新 task_id 再发一张（极窄窗口）。
- 回归：outbound.test.ts「proactive template cards」9 例、sdk-adapter.test.ts 2 例。

### 2.-11 现网 -10 反馈：「新指令冲突」与裸「（回复完毕）」（3.0.0-11）

两条现网反馈，都是通知类 final 的表达问题；根因链路只定位到插件侧能确认的部分：

- **「之前任务还在处理中，新指令冲突啦…」且回答从未到达。** 发出点有两个：①`reply-orchestrator.ts` 的 `dispatch-busy-not-accepted`——核心对同一消息两次返回 flagless 零结果（第一次后等 500 ms 重试）。零结果来源两种、插件不可区分：回复操作占用（`finishReplyOperationBusyDispatch`，reason=reply-operation-active）与入站去重（`claimInboundDedupe` duplicate/inflight，key=[agent 作用域, 路由, msgid]，TTL 20 分钟）。现在按 `resolveActiveEmbeddedRunSessionId(sessionKey)` 分流：有 run 说「任务冲突」，无 run 说「（这条消息没有被处理…请重新发送）」。②`dispatcher.ts` 的 `pre-dispatch-run-busy`——核心 embedded run 登记表报告该会话有 run、abort 被拒（7.1 在终态提交后冻结 abort）、settle 窗口内不释放，文案不变（核心确实有 run）。**根因未定案**：现网这台机器同一时段有 `EmbeddedAttemptSessionTakeoverError`、`deferred-close-declined bodyChars=561 deliveredChars=0`、`stream-final-skip-unreliable`，最像的是上一轮遗留的 run / 回复操作没释放；下次发生时按第 5 节 5.10 捞日志。已排除：`welcomeText` 已配置的 `enter_chat` 走静态欢迎语，不占会话；Bot WS 文本帧没有 msgid 去重，但没有重复投递证据，不加。
- **思考十几分钟后只收到「（回复完毕）」。** 对应 `stream-final-skip-unreliable` 后的推送：final 正文为空且 `accumulatedThinkingText` 非空时，`reasoningOnlyFinal` 分支把正文置为完成标记。现改为 `REASONING_ONLY_FINAL_NOTICE`（「（本轮没有生成正文回复，可重新发送一次指令）」）。单聊里空 final 会带 fallback 标记走 deferred 路径、不推标记，所以到这个分支的 final 是核心以 `queuedFinal` 交来的「有 final 但正文为空」，例如整段是 `<think>` 块。上游原因不在本插件。
- **通知类 final 不再追加「（回复完毕）」。** 追加点有三处：`shouldAppendStreamCompletionMarker`、`deliverNormalFinalViaStream` 里的 `fallbackAppendCompletionMarker`（死窗回退推送，对所有非 deferred 正文追加，这就是两张截图里标记的来源）、`scheduleFinalPushRetry` 的 `appendCompletionMarker`。通知通过 `channelData.wecomNoticeFinal` 标记三处全部跳过；`reasoningOnlyFinal` 分支自己置 `noticeFinal = true`。
- 回归：reply.test.ts「closes reasoning-only streams by saying no answer was produced」「pushes the no-answer notice instead of a bare marker once the window is dead」（复现 846608 死窗后的推送路径）「never appends a completion marker to a handoff notice final」；reply-orchestrator.test.ts「answers a flagless zero result with the notice that matches the core's run state」两例；dispatcher.test.ts「reports the unprocessed notice once after one flagless retry」。

### 2.-10 对抗式审核跟进（3.0.0-11）

对 3.0.0-7 至 3.0.0-10 的提交与本文件做了一轮对抗式审核，四个修复没有阻断性缺陷；以下是审核后的改动与决定（随 3.0.0-11 发布，详见 changelog/v3.0.0-11.md）：

- **A 已改**：`closeOpenedStreamSilently` 收尾正文为空时不再复用 placeholder。3.0.0-7 的做法让「⏳ 正在思考中...」成为气泡终态，在 `wecomExternalFinalDelivered`（答案已作独立消息推送）与两条消息合并两种场景下尤其误导；现改为收在 `（回复完毕）`。有意识的取舍：deferred 回合无预览时收尾帧同样是 `（回复完毕）`，只表示这个气泡结束；「deferred 回合不挂（回复完毕）」针对的是答案还会跟在后面的正文与进度推送（4302 行 `!deferredTurn` 守卫不变）。回归：reply.test.ts「finishes an opened placeholder stream without sending an empty terminal frame」。
- **B 已改**：media.test.ts「expands ~」改用 `vi.spyOn(os, "homedir")`，不再改写 `process.env.HOME`。threads pool 下 worker 线程的 `process.env` 是副本，libuv 的 `uv_os_homedir` 读不到，该用例必红；默认 forks pool 下通过，所以发版记录的 865/865 成立，但第 7 节推荐审核 agent 用的 threads 命令跑出来是红的。生产运行在主线程，不受影响。
- **C 已改**：reply.test.ts「flushes media deferred by a block before closing a deferred turn」新增断言：终止帧在全部附件上传之后发出，且收在用户已见的正文上。`flushDeferredMedia` 与 final 媒体路径的三处差异保留为已知差异，见第 5 节 5.9。
- **D 不改**（评估结论）：核心 reasoning 回调在 embedded 车道（`selection` / `btw`）发的是当前思考段的累计快照且**不带** `isReasoningSnapshot`，只有 CLI 车道（claude live session）带该标记。按标记分叉等于维护两套合并逻辑，而 3.0.0-9 的末行前缀启发式与核心自己的 `mergeReasoningProgressText` 思路一致、已覆盖现网日志形态。出现启发式漏掉的真实日志再改。
- **E 不改**（评估结论）：企微 markdown-v2 子集（群机器人 webhook 文档 path/99110 的 markdown_v2 节；智能机器人长连接文档 path/101463 的 markdown.content 链接到同一节；SDK `StreamReplyBody` 注明 stream.content 支持 Markdown）只列标题、字体（斜体 / 加粗）、列表、引用、链接、分割线、代码、表格，**没有任何删除线语法**。单个 `~` 从来不是企微构造，-8 保留它是对的；`~~` 继续降级为纯文本。官方插件 Bot WS 车道（monitor.ts）不改写模型 Markdown，直接流式发送。`>`、有序 / 无序列表、表格都在子集内，-8 把块级步骤换到独立行得到的是文档定义的渲染。残余风险只剩客户端若私自实现 GFM 删除线，也只影响 `~x~` 这种两侧无空格的写法，日期区间 `1/1 ~ 9/7` 不构成定界符。

### 2.-9 deferred 媒体收尾（3.0.0-10）

`block` 暂存媒体后，正文已显示的 deferred 回合原先直接关闭流，附件未进入 final 的上传分支。现在关流前处理暂存媒体，记录发送结果，失败时尝试主动提示并返回 false；不增加自动重试。Bot webhook 的非图片与异常分支继续处理剩余媒体，不再退出整个循环。修复提交 `80d4159`，详见 changelog/v3.0.0-10.md。

### 2.-8 思考块累计快照（3.0.0-9）

OpenClaw reasoning 回调的累计快照曾被通用合并逻辑误当成新段落，形成 `No`/`No new`、`Let`/`Let me`、`Finance`/`Finance still` 重复阶梯。新增 reasoning 专用合并，仅替换当前末行的延续快照，真正的新句子继续追加；正文合并逻辑不变。回归测试见 `src/transport/bot-ws/reply.test.ts`。

### 2.-7 长任务过程 Markdown（3.0.0-8）

两版 OpenClaw 实际 commentary 转换均复现换行压平；适配器单波浪号规则会进一步误删日期区间。修复限定在过程显示层恢复有完整分隔行、列数一致的表格，保留原始步骤与送达状态；单个 `~` 不再删除。对抗检查还复现并修复了步骤编号破坏行首块语法，以及后续步骤被解析成表格行的问题。

新增 35 个用例，涵盖健康流窗/过期推送、重复快照、表格前后边界、代码与转义竖线、半行和歧义输入。详见 changelog/v3.0.0-8.md。真实企微客户端渲染仍待部署后验收，不对上游已丢失的任意列表/代码结构做猜测恢复。

### 2.-6 空白 Bot WS 气泡（3.0.0-7）

复现：连续发送两条消息，第二条被 OpenClaw 接管到仍在运行的回合；核心返回 `noVisibleReplyFallbackEligible`，插件关闭没有正文或预览的流。旧逻辑发送空终止帧，企微客户端显示空白气泡。

修复：`closeOpenedStreamSilently` 在收尾正文为空时不再发空终止帧。3.0.0-7 复用已发送的 placeholder 文案；3.0.0-11 起改为收在 `（回复完毕）`（见 2.-10）。已有正文仍使用原内容，流窗口失效和 supersede 分支不改变。回归覆盖见 `src/transport/bot-ws/reply.test.ts`，详见 `changelog/v3.0.0-7.md`。

### 2.-5 运行时上下文围栏（3.0.0-5 已包含）

复现用例：`reply-orchestrator.test.ts`「keeps a runtime-context fence out of the process steps the real dispatcher forwards」（真实分发器：final 被核心剥掉、preamble 原样到达——两条线一致）与「strips a quoted runtime-context fence from reasoning before it reaches the bubble」；`inbound.test.ts`「neutralises runtime-context delimiters typed by the user」。三条不变量：
- 三条入站车道的用户文本在进入 `finalizeInboundContext` 前经 `escapeInternalRuntimeContextDelimiters`，转义形态与核心对子代理 / MCP 文本所用的相同。
- `enqueuePreamble` 与 `onReasoningStream` 经 `stripInternalRuntimeContext`：整块删除、未闭合的开围栏截断其后全部、行内提及保留——与核心同名函数同行为。final / block 不重复处理（核心 `sanitizeUserFacingText` 已剥）。
- 这些辅助函数两条线都没有公开 SDK 入口，故本地实现；核心若改分隔符，需同步 `src/shared/internal-runtime-context.ts` 里的四个常量。

残留（刻意不改）：模型在 final 里只复述 notice 句子「This context is runtime-generated…」而无围栏时，核心与插件都不剥，与核心自带渠道一致。

### 2.-4 长任务收尾、双版本兼容、Bot WS 提速（2.7.260-26）

收尾假状态两条机制的复现用例：`long-task-progress.test.ts`「死窗后的收尾…」、`gateway-sim.test.ts`「closes an ACK-untrusted bubble…」与「finishes an externally answered bubble…」。三条不变量：
- 带正文的推送不缀时钟；只带步骤 / 思考 / 什么都没带的推送照旧（`maybeSendPreviewExpiredNotice` 里 `undeliveredProgress ? "" : formatElapsedStatus(elapsedMs)`）。
- 任何 finish 帧都经 `stripElapsedStatusLine`；`closeUntrustedBubbleAfterPush` 只在 `deliverNormalFinalViaStream` 的两个「活着但不可信」分支、推送成功之后调用，从不用于 terminal-fallback 分支（final 帧可能已落地）。迟到 ACK 确认在 settle 后也刷新 `lastPreviewText`（评审发现的正文丢失窗口）。
- `resolveStreamFallbackText` 余量为空且非错误时只返回 `FINAL_COMPLETION_MARKER`。

双版本兼容的规则：**不探测版本、不分叉**，每个 openclaw import 必须在两条线的导出表里都存在，`src/openclaw-sdk-imports.test.ts` 维护允许列表；新增子路径前用 `npm view openclaw@<version> exports` 两边核对。`infra-runtime` 仅为 `resolvePreferredOpenClawTmpDir` 保留（8.x 的 focused 家在 file-access-runtime，7.1-2 没有）。8.2 的 `file-access-runtime` 不带 .d.ts，compat 脚本用 shim；`agents.list` 在 8.x 是非枚举只读投影，名册探测用属性访问而不是 structuredClone。8.x 上 `runEmbeddedAgent` 直接调用需要网关准备的执行上下文，探针改用 `openclaw plugins inspect wecom --runtime --json`（临时 OPENCLAW_STATE_DIR）。

提速两项：死窗后带正文的推送用 `PUSH_BODY_MIN_INTERVAL_MS`（20 s）自己的节奏，仍在 `longTaskStatusGateAt()` 之后；死窗上新到的 block 直接唤醒推送车道。气泡帧 `WECOM_STREAM_PREVIEW_MAX_CHARS` 与冻结阈值 `BLOCK_PREVIEW_MAX_CHARS` 都是 5000（final 帧早已 5000/15360）；推送分片 `WECOM_STREAM_MAX_CHARS` 仍 3500，因为主动推送 15 KB 上限没有现网证据。**没有做滑动尾巴**：窗口一死气泡就是永久记录，滑过去的正文要么整段重发要么按前缀书签丢失。

已知但未改：正文预览 5 分钟冻结后不再向企微发帧，死窗只能由步骤帧、工具阶段 90 秒心跳或 8 分钟状态帧撞出来；纯正文、无工具的回合会等到 8 分钟。可选修法是冻结后每 20 秒发一帧同内容探测帧。

### 2.-3 媒体指令导致的整份重复与措辞阈值（2.7.260-25）

**重复内容。** OpenClaw 核心把同一个答案用两种形状交给插件：

- block 走 createBlockReplyDeliveryHandler → normalizeReplyPayloadDirectives，写死 `extractMediaDirectives: false`，
  所以 `MEDIA:<path>` 原样留在块文本里；
- final 走 splitMediaFromOutput，剥掉指令之后还执行
  `.replace(/[ \t]+\n/g,"\n").replace(/[ \t]{2,}/g," ").replace(/\n{2,}/g,"\n").trim()`——**所有空行被压掉**。

插件按字节比对判成两段不同文字，拼接：整份答案发两遍，中间还漏一条本地路径给用户看。

修复两层，第二层才是根治：

1. 摄入边界 `stripMediaDirectives`（在 `const text = ...` 处对每个 payload 生效），镜像核心规则：
   围栏用**真实**状态机（同字符、长度不短于开围栏、其后只有空白才闭合；布尔量切换会在 ```js … ~~~ … ``` 上错位）；
   逐 token 只认 https URL 与路径，**裸文件名不在此列**（核心只在整段 payload 上才用裸文件名规则，
   这正是 `MEDIA: 设计稿 v2.png` 仍能成为附件的原因）；一行里指令旁边的字保留；
   恰好一个 token 命中且整段读起来是一条路径时整行让位。
2. 比对处 `mergeReplyText` 在字节判定失败后，用 `respaceLikeCore`（核心那三条替换本身）再比一次。

**不要**改用「抹掉所有空白」来比：那会把「先错误缩进、再正确缩进」的两段代码判成同一段而丢掉后者。
**不要**在这两条新分支上用 `normalizeDedupText`：它连标点与大小写都抹平，`内存 15GB` 会盖掉修正后的 `内存 1.5GB`。

**书签不变式（改这里必看）**：final 是块的超集时，拼接结果必须是「保留已发出的字节 + 只追加新增尾巴」
（`offsetAfterSqueezedPrefix` 按非空白字符计数定位切点）。整体换成 final 的排版会让
lastDeliveredBodySourceText / previewFrozenDeliveredSourceText 全部失效，死流后的补发会重发用户看过的内容。

**措辞阈值。** 流窗口早死时 longTaskStatusGateOverrideAt 把推送车道首格拉到 5 分钟，
而该车道原本把「长任务处理中，请勿打断」写死、不看时钟（实测 t=300s 即出现）。
现让 formatElapsedStatus 按 elapsedMs 自选前缀——不是修一个调用点，是取消所有调用点跟阈值唱反调的能力。
五条 gateway-sim 用例的期望值随之改为轻量措辞并追加 not.toContain(LONG_TASK_STATUS_PREFIX)，断言比原来强；
一条 8m00s 的用例不变（走回执不可信路径、无 gate override）。

### 2.-2 流窗口关闭后的思考块传递（2.7.260-23）

企微流窗口约 6 分钟关闭后，气泡再也刷不动，唯一通道是主动推送（sendMessage 发新消息）。
推送车道原本明确排除 reasoning（注释：Reasoning stays out — only the visible body travels this way）。
那条规则在气泡活着时成立，气泡一死就等于丢弃：一个只思考、不产出正文的回合完全静音。

修复：
- sendMarkdownChunksViaActivePush 新增可选 thinkingBlock，**分片前先从预算里扣掉占位**，再拼到第 0 片前面。
- 必须拼在 wire 文本之外：chunkWeComMarkdownWireV2 会把 <think> 转义成 &lt;think&gt;，
  那对模型输出是对的（防止模型写字面 <think> 撑爆客户端），对我们自己合成的块是错的。
  与 final 走流时 prependThinkingWithinFrameBudget 的做法一致。
- maybeSendPreviewExpiredNotice 用「正文在场时」那份限幅（800 字符 / 2400 字节）算思考窗口，
  计入 hasNewContent，书签 pushedThinkingText 只在确认推送成功后推进（与 pushedFastModeText 同构）。

节奏：正在思考时每分钟一条；推理不动时 undeliveredThinking 为空，自动退回 5 分钟静默节奏。
三条 gateway-sim 用例的期望值随之变化（两条改为 toContain + 断言思考块在场，一条时间点 8:00/13:00 → 5:00/10:00），
不是放宽——禁改 34 的 8 分钟绝对阈值管的是无内容的纯时钟推送，未被触动。

### 2.-1 模板卡片出站能力（2.7.260-21 新增）

此前 wecom-send-template-card 技能随包发布，但本 fork 没有任何出站卡片实现——模型照技能吐出的 JSON 代码块会被当普通 markdown 发给用户。按官方 2026.8.17 移植补齐。

- src/capability/card/parser.ts：抽取、字段类型修正、必填补全、简化格式转 API 格式、task_id 重新生成、流式遮罩。解析失败或 card_type 不合法的代码块保留在正文里（那多半是模型贴给用户看的普通 JSON）。
- src/capability/card/manager.ts：进程内缓存（TTL 24h / 上限 300）、按 chat_type 主动推送、template_card_event 回调更新。
- 接入点三处：reply.ts 的 renderPreviewFrame（遮罩，放这一层是为了三条预览车道行为一致）、reply.ts final 路径（抽取并推送，正文只留剩余文字）、sdk-adapter.ts 的事件分发（先更新卡片再照常派发给 agent）。
- 与官方有意保留的四处差异（日志不打卡片 JSON、发送失败要告诉用户、核心字段缺失跳过不发、群聊带 chat_type）见 changelog。

### 2.0 对抗式评审：上一轮候选的三处问题（本版修复）

上一轮候选写的两条修复，复现后判定如下。所有结论都有实测数据，不是读码推断。

1. **冻结状态定时器仍会空转。** 候选给 startPreviewStatusInterval 加了五个守卫，漏掉“流仍可写、ACK 一直不回”（streamAckUnreliable 锁死而 streamUpdateUnreliable 仍为 false）。实测 200 次 timer 步进出现 98 个 0ms 定时器，只推进 79.6 秒虚拟时间，replyStream 调用 297 次（约 3.7 次/虚拟秒，设计是 60 秒 1 帧）。
   根因是车道语义不一致：本车道的状态槽只在**确认送达**时消费，而 sendPlaceholder 与 maybeSendPreviewExpiredNotice 都是**派发即消费**；一帧未确认 → 槽位仍到期 → 重挂算出 0ms → 立即重进。
   修复：startPreviewStatusInterval 增加 minDelayMs，“跑完一轮之后”的两个重挂点传 LONG_TASK_STATUS_INTERVAL_MS，冻结时首次挂载仍传 0。修复后 0 个 0ms 定时器，200 步覆盖 2.6 小时虚拟时间。
   注意：先试过“派发即占用槽位”的对齐写法，它会把死流场景下推送车道的接管推迟整整一分钟（8:00 静默到 9:00），5 条既有用例变红，已放弃，不要再走这条路。

2. **closeDeferred 不再关闭企微流。** 探针对比：基线发 replyStream(<用户已看到的文本>, finish=true)，候选什么都不发。仓库其余所有终态路径都会发 finish=true；不收尾的流会让气泡在整个窗口期（约 6 分钟）保持“正在生成”。
   修复：closeDeferred 改走既有 closeOpenedStreamSilently(lastPreviewText)，编排层补 await sealProgress()。

3. **closeDeferred 静默丢正文。** 探针对比：两段 block、第一段送达后窗口关闭，基线推送“继续输出：\n\n第二段未送达的尾巴。”，候选推送为空。这比它要修的问题更严重，也违反“宁可有限重复，不静默丢答案”。
   真实边界：那句“最终回复已完成，以上预览内容即为完整回复。”只在 remainder 为空时由 resolveStreamFallbackText 产生。
   修复：closeDeferred 返回 boolean，回合仍有未送达正文时返回 false，编排层落回既有 final 通道（分片/重试/书签/去重都在那里，不重写）。

候选原有的两条 deferred 用例去掉生产改动后照样通过、不具判别力，已改写为断言收尾帧 finish=true 且不含完成文案。新增两条回归均经反向验证。

### 2.1 长任务后段定时器空转

#### 用户现象

- 短任务基本正常，长任务运行到约 8 到 10 分钟后更容易出现 LLM request failed、LLM request timed out 或回复不完整。
- 企微流式气泡在长任务后段停止更新，最后的状态或答案可能改走另一条消息。
- 旧实现会在状态帧失败后持续占用进程，表现为卡顿、无后续反馈或测试无法推进时间。

#### 已确认的根因

1. WeCom SDK 对同一个 req_id 只维护一个串行 ACK 槽；流式窗口约在 6 分钟后失效，插件 callback claim 约在 8 分钟后到期。
2. 旧插件在冻结状态定时器触发后，没有等待当前异步发送结算就立即安排下一次刷新。
3. 当发送被 replyStreamNonBlocking 跳过、ACK 尚未返回、或 callback 所有权已失效时，下一次到期时间已经落后于当前时间。
4. 插件因此反复创建 setTimeout(..., 0)，形成事件循环空转，可能延迟 OpenClaw 的 CLI 输出解析、I/O 或 watchdog 处理。
5. OpenClaw 最后把底层异常统一显示为 LLM request failed.；该文案不是插件生成的，也不能单独证明模型先失败。

#### 修复

见 src/transport/bot-ws/reply.ts 的 startPreviewStatusInterval：

- 状态定时器只在当前发送 Promise 完成后重排；
- ACK 在途、pending preview、状态发送中、流已失效或回合已被接管时禁止重新挂载；
- 流窗口确认失效后停止旧流定时器，由主动推送继续报告状态；
- 不改变成熟的 final 分片、重试和去重策略。

#### 证据

- 临时移除新守卫后，8 分钟到 13 分钟场景重新卡死并触发 30 秒测试超时；恢复后正常收到 8 分钟和 13 分钟推送。
- 已覆盖 ACK 在途、supersede、callback claim 到期三种竞态。
- 相关测试：
  - src/transport/bot-ws/reply.test.ts 中的 ACK 在途和 supersede 用例；
  - src/transport/bot-ws/gateway-sim.test.ts 的长任务状态用例。

### 2.2 deferred 回合的伪完成

#### 用户现象

过程气泡已经显示，但 OpenClaw 暂时没有 final 时，旧逻辑会再发一条“以上预览内容即为完整回复”，用户误以为过程就是答案。

#### 修复

见 src/runtime/reply-orchestrator.ts 的 deferred 分诊：

- ReplyHandle 增加 closeDeferred；
- deferred 回合只关闭本地临时流，不发送伪造完成文案；
- 后续真实 final 仍可通过同一 handle 投递；
- markRunActivity 和 closeDeferred 已透传到 runtime wrapper。

相关回归覆盖普通正文预览、preamble 预览和 message_tool_only。

## 3. 用户补充问题逐项状态

| 问题 | 状态 | 交接判断 |
| --- | --- | --- |
| 过程气泡同一句重复 | 已修复已复现类型 | 相邻同文 preamble 会合并，重复的工具标签不再展示。非相邻且确实由模型重复生成的句子仍保留，避免误删业务内容。 |
| Tool Call / Exec 过程噪音 | 已修复 | 工具生命周期只作为“任务仍在运行”的事实，不再把命令、路径、参数或工具标签发给用户。 |
| 过程内容最终被清理 | 设计明确 | 过程是临时进度，final 到达后只保留答案；按用户要求不放入思考块。 |
| 过程气泡后最终答案不完整 | 核心投递路径已修复 | 流过期、ACK 延迟、主动推送和 final 分片重试均有回归；若 OpenClaw 根本没有生成 final，插件不能凭空恢复。 |
| 长任务无提示、工具阶段假死 | 已修复核心路径 | 使用时间驱动心跳、工具阶段沉默检测和流过期后的主动推送。 |
| LLM request failed / timed out | 插件触发器已修复，不能承诺所有上游错误消失 | OpenClaw 自身 CLI watchdog 仍独立存在；发生新案例时必须用 reqId 对齐原始日志。 |
| 重复 Compacting context / 压缩失败 | 未在插件中修复 | 已在不加载 WeCom 插件的纯 OpenClaw 环境复现，是 OpenClaw 上下文压缩行为；建议 reserveTokensFloor >= 50000，必要时启用更早的 precheck。 |
| Windows archive changed during validation | 原因已定位，未做代码修复 | 更像映射盘、NAS 或同步盘的文件身份变化，不等于包损坏。复制到本地 NTFS、校验 SHA-256，再用 npm-pack:<local-package-path> 安装。 |

## 4. 已关闭且不要重新打开的稳定语义

- 过程边界：同一 item 更新原位替换；相邻新 item 同文视为同一句被 flush 边界切开的自述；前缀延续合并；非相邻真实重复保留。
- 过程日志：工具回合按步骤追加显示；流死亡后由 durable 前缀书签增量推送；只有确认送达才推进书签。
- 思考块：必须做 wire 安全化；只显示最新窗口；正文在场时让位；不能因为思考块截断而吞掉答案或切断 emoji 代理对。
- 流过期：846605 或 846608 表示旧流不可再写，转主动推送；单次 ACK 缺失不等于已证明未送达。
- 回调所有权：req_id 不是天然唯一；使用 messageId + ownerToken + TTL，冲突、缺失、过期或 pending ACK 时 fail closed。
- final 可靠性：只能从未确认分片续传；已确认的可见旧 final 被新消息接管后按既有 B3 语义不再复活。
- 入站合并：同一发送者的相邻文字和媒体可以合并；附件是输入，不能因前一回合已经开始回复就丢掉；不同成员内容不能跨人合并。
- 生命周期：supersede 或 transport stop 才会中止对应 OpenClaw run；普通流 ACK 或窗口失效不会主动 abort 模型 run。

## 5. 当前仍开放的边界与风险

这些不是本轮声称已解决的内容：

1. （3.0.0-16 已处理）群聊中不同成员接管任务时，旧回合现在显示「本条未处理完，如仍需要请重新发送」，不再显示“合并思考”。
2. 流仍健康但预览已冻结（5 分钟或 5000 字）时，冻结之后的新正文要等到 final 才显示，这是刻意的：气泡活着时 final 会整帧替换它，提前推送余量只会在 final 到达时重复。死窗后的余量自 2.7.260-26 起按 20 秒推送；但冻结后正文块不再发帧，死窗要靠步骤帧 / 90 秒工具心跳 / 8 分钟状态帧撞出来（见 2.-4）。
3. 回合前 120 秒内流就失效且此前没有成功预览时，后台通知存在窄场景被取消的可能。
4. ambiguous 主动推送重试仍有有限重复风险，当前上限为 3 次；这是“宁可有限重复，不静默丢答案”的明确取舍。
5. 真实 Windows、企业微信网关和客户端仍未全面验收；网关模拟器不能代替真机验证。模板卡片的**渲染与点选后就地更新已由使用者在真机确认通过**（2.7.260-21）；2.7.260-22 修的回调文本仍需真机复验——点选后应看到 agent 基于实际选择的回复，而不是「已收到 … 事件」。测试步骤见第 9 节。Windows 侧还缺 CLI 子进程 spawn、插件私有 node_modules 里 @wecom/cli-win32-x64 的 require.resolve、WECOM_CLI_CONFIG_DIR 的 0700 可写性；官方没有 win32-arm64 平台包，目标机若是 ARM 则整条 CLI 链路不可用。
5.4 2.7.260-25 的一个**刻意取舍**：两段文字只差空白时，已经发出去的那份字节胜出。
    好处是所有投递书签保持有效，推送车道不会重发用户看过的内容；代价是模型「先给错误缩进、
    再给正确缩进」的同一段代码，气泡里留的是前一份。属产品取舍而非技术限制，可以反过来。
5.5 2.7.260-25 需真机复验两点：①带附件的长报告只出现一次、且不含 `MEDIA:` 本地路径；
    ②8 分钟以内不再出现「长任务处理中，请勿打断」。若仍见到后者，需要 `[wecom-preview] expired-notice … elapsedMs=` 日志行——
    现场描述的「2 分钟」版本本轮未能复现，且静态可证下一格恒 ≥ 开始 + 5 分钟。
5.6 2.7.260-26 需真机复验：①长任务答案末尾不再有时钟；②答案改走推送时上方气泡应已关闭且不带时钟（日志 `stream-final-skip-unreliable` 新增 `ackUntrusted` / `windowDead` 字段区分两种收尾）；③气泡帧最大从约 10 KB 变为最多 15 KB、每 1.5 秒一帧，看长答案流式是否顺畅；④死窗后长任务后段消息条数会变多（每 20 秒最多一条正文推送）。
5.7 8.x 行为差异（未改代码）：零可见输出的回合，8.x 核心自己投递英文兜底「No reply was generated for this message…」并报告 `noVisibleReplyFallbackDelivered`，7.x 由插件发中文提示；插件对两种形态都处理正确，措辞不同。已安装实例升到 8.x 必须手动补 `plugins.entries.wecom.hooks.allowConversationAccess=true`（向导只在安装时写）。
5.8 核心层事实（改运行时上下文相关代码前先知道）：核心只对自己嵌入的不可信文本（子代理结果、MCP 应用上下文）转义分隔符，从不转义渠道入站，自带渠道亦然；`onCommentaryText` → `onItemEvent` 的 preamble 与 reasoning 不经 `sanitizeUserFacingText`。伪造入站上下文是核心层面对所有渠道的通病，插件只堵自己这三条门。
5.9 `flushDeferredMedia`（3.0.0-10）与 final 媒体路径的三处已知差异（2026-09-12 审核记录，未改）：①flush 循环不看 `supersededByNewInbound` / `runtimeRetired`，final 路径在接管时 break、退役时 return，最坏是用户换话题后旧回合的文件仍陆续到达；②失败提示 `媒体发送失败：<路径>` 把本地路径发给用户，与 final 路径一致，属既有行为；③上传期间气泡仍开着，大文件拉长关流帧撞死窗的窗口，后果只是 `onFail` 记一条 `lastError`，无用户可见通知。碰这段代码时顺手对齐即可，不值得单独发版。
5.10 「新指令冲突 / 消息未被处理」根因未定案（2026-09-12）。下次现网再出现时捞这几组日志（事发前后 15 分钟、同一 sessionKey）：`dispatch-handoff-retry`、`dispatch-busy-not-accepted sessionId=…`（`n/a` = 核心无已知 run，指向去重或回复操作遗留）、`pre-dispatch-run-drain / pre-dispatch-run-busy`（核心有 run 但 abort 被拒）、上一轮的 `error-final` / `deferred-close-declined` / `stream-final-skip-unreliable` / `EmbeddedAttemptSessionTakeoverError`、`[wecom-runtime] inbound` 是否同一 messageId 出现两次（重复投递）。核心自己对这两种零结果都不打日志。若定位到遗留回复操作，核心的 stale 恢复只在 diagnostics 开启时生效，插件侧不能 forceClear（会把健康 run 标成 run_failed）。
5.1 仓库 package-lock.json 为 0 字节，npm audit --omit=dev 返回 ENOLOCK。生成 lockfile 会改变安装解析，属于会影响使用者的动作，需用户点头，至今未生成。
5.3 补发改走 wecom-cli 已评估并**否掉**：CLI 的 chat_id 必须取自本次 sessions list（技能明文禁止历史 chat_id），
    只能发给授权人与最近 10 个会话（长任务的目标会话可能已掉出窗口），子进程时延 300~500ms 且按 botId 全局串行，
    等于让「最后一条通道」比主路更脆。唯一可能有价值的位置是「WS 彻底不可用」时的末端兜底——今天两条推送路径共用
    同一条 WS，都断则答案丢失；但需要先有现网 active-push-failed 证据与真机确认 message aibot send 的发送身份，
    未验证前不写代码。
5.2 入站视频首帧提取（ffmpeg）是**明确不做**，不是遗漏：官方 src/webhook/video-frame.ts 只在它自己的 webhook 链路，官方 Bot WS 主链路同样没有；引入 ffmpeg 是装了才生效、没装静默失效的硬外部依赖，收益在本 fork 主链路上是推测性的。要做请单独立项。
6. 当前测试无法单独证明某个生产 LLM request failed 的原始 provider 或 network 错误。复现时要同时保存：
   - 插件日志中的 [wecom-reply] error-final 与 reqId；
   - OpenClaw 的 embedded run agent end 与 rawError；
   - 是否出现 callback-stream-disabled、update-ack-missing 或 status-watchdog-stopped。
7. OpenClaw CLI watchdog 是独立配置项。当前 2026.7.1-2 的 fresh 默认上限为 600 秒，resume 默认上限为 180 秒；不要把它与插件的 WeCom 流窗口混为一谈。需要允许更长无输出阶段时，在 OpenClaw 配置中单独调整 agents.defaults.cliBackends.<runtime>.reliability.watchdog。

## 6. 架构与排查入口

### Bot WS 主链路

src/transport/bot-ws/sdk-adapter.ts
→ src/runtime/dispatcher.ts
→ src/runtime/reply-orchestrator.ts
→ src/transport/bot-ws/reply.ts
→ WeCom SDK replyStream / replyStreamNonBlocking / sendMessage

- sdk-adapter.ts：WS 生命周期、req_id owner claim、入站帧和主动推送 handle。
- dispatcher.ts：pending 入站、同 peer 接管、OpenClaw run 的 abort/drain 和生命周期 barrier。
- reply-orchestrator.ts：OpenClaw 回调、过程排队、deferred/final 分诊。
- reply.ts：气泡、ACK 槽、流过期接管、分片、书签、重试和最终投递。

### 关键时序常量

- WeCom stream frame 预算：15360 bytes；气泡帧与 final 单段上限均为 5000 字符；主动推送分片 3500 字符。
- 流式过程预览冻结阈值：约 5 分钟或 5000 字符（B2 门禁字面匹配该值）。
- 长任务状态首格：回合开始后 8 分钟；正常状态网格每 60 秒；死窗后带正文的推送自己按 20 秒节奏，不缀时钟。
- 状态措辞由时钟决定，不由调用点决定：< 8 分钟一律「【处理中，已用时X】」，≥ 8 分钟才是「【长任务处理中，请勿打断，已用时X】」。死流会把推送首格拉到 5 分钟，但措辞不跟着提前。
- 工具阶段沉默心跳：90 秒；无新内容的后台状态推送静默 5 分钟。
- 本地单次 WeCom 发送超时：8 秒；pending ACK 宽限约 5.5 秒。
- callback claim TTL：8 分钟；状态刷新看门狗上限：1 小时。

### 诊断原则

- 先看 reqId 和 transport 路线，再判断是模型错误、流投递错误还是主动推送错误。
- 不把错误文案出现当成模型请求第一次失败的证据。
- 不把 ACK 缺失直接当成消息未送达；只有企微明确拒绝码才可推进永久气泡书签。
- 不在渲染层做模糊语义去重；判断重复前先区分同一 item 快照、跨 item flush、真实模型重复和重复投递。

## 7. 当前验证证据

### 3.0.0-30 发布验证（2026-12-11）

- OpenClaw 2026.7.1-2 与 2026.9.1：tsc 0 错误，全量 Vitest 70 个文件 / 923 个用例通过；B1 / B2 / B3 READY；build、verify-dist、`git diff --check` 通过。
- 9.1 的 Claude Messages 传输同样读取 `options.metadata.user_id`（只核对了源码，未在 9.1 上实际跑对话）。
- 端到端（7.1-2，本地假 Claude 接口记录请求，不需要真实 key）：同一用户连续两轮 `session_id` 相同且等于会话 ID，换用户则不同；API key 照常发出；关闭开关后请求体除 `metadata` 外与开启时完全一致；内置 `anthropic` 不被注册。
- 两次 `npm pack` 一致：`yanhaidao-wecom-3.0.0-30.tgz`，273 个文件、701,093 bytes，无测试文件。SHA-256 `99e9e0d07b7694dd4d8473cb0eacabe3544c448427775a81ae054f09d4654837`，npm shasum `3aaef9e3f2a08d992c3ce84bd6688ed4d5321674`。
- 隔离安装（临时状态目录 + 生产形状四账号配置 + 生产 session 配置）：install、`config validate`、`plugins inspect --runtime`（3.0.0-30，loaded，providers `it-server`，diagnostics 为空）、`channels list` 四账号，以及用正式包跑三轮对话核对 `session_id`，均通过。
- 未做：经真实 New API / sub2api 的线上验证（需部署后看 sub2api 日志或缓存命中率）；真实企微客户端验收。

### 3.0.0-19 发布验证（2026-12-10）

- OpenClaw 2026.7.1-2：tsc 0 错误，全量 Vitest 69 个文件 / 919 个用例通过；B1 / B2 / B3 READY；build、verify-dist、`git diff --check` 通过。
- 技能：63 条 `sheet` 命令全部存在于线上命令目录，可解析的 JSON 示例逐个按线上请求 schema 核对通过。两个 Python 脚本用真实 `openpyxl` 运行，GBK 管道输出正常；`recalc.py` 的 Linux / Windows 分支与超时用桩程序模拟通过。
- 两次 `npm pack` 一致：`yanhaidao-wecom-3.0.0-19.tgz`，272 个文件、699,680 bytes，无测试文件。SHA-256 `877bd33a9784dad95ea190cd6a57d7b3ffbca9783ba95215f6c1ae89a76e8e39`，npm shasum `f2267cdea95436e4c4185c6cc2e4cd497ae539ce`。
- 隔离安装（临时状态目录 + 生产形状四账号配置）：install、`config validate`、`plugins inspect`（loaded，3.0.0-19）、`channels list`、`skills info wecomcli-sheet`（Ready）通过。
- 未做：真实企微凭据下调用新接口（机器人是否有全部权限待现场确认）；真实 Windows + LibreOffice 运行脚本；真实企微客户端验收。

### 3.0.0-18 发布验证（2026-12-10）

- OpenClaw 2026.7.1-2：tsc 0 错误，全量 Vitest 69 个文件 / 919 个用例通过；B1 / B2 / B3 READY；build、verify-dist、`git diff --check` 通过。
- 新增 3 个用例（`welcomeText` 未设置 / 空串 / 纯空白：不派发、不发任何内容、有日志，随后的文本消息照常派发），修复前全部失败。配置了欢迎语直发、`template_card_event` 与 `auth_change_event` 照常派发由既有用例覆盖。
- 两次 `npm pack` 一致：`yanhaidao-wecom-3.0.0-18.tgz`，258 个文件、630,811 bytes，无测试文件。SHA-256 `b165705ebe475399cdd0285b20e297be74b333badc5d8fa484231fc18ac6e9ca`，npm shasum `a18b816636b96beeae5377b563938f3f245a2219`。
- 隔离安装（临时状态目录 + 生产形状四账号配置）：install、`config validate`、`plugins inspect`（loaded，3.0.0-18）、`channels list` 通过。本机 I/O 慢时 7.1-2 的解包会撞上 120 秒上限（3.0.0-17 的包同样复现），重试即可，与包内容无关。
- 未做：真实企微客户端验收；未在现网日志确认空响应与降级消失。

### 3.0.0-17 发布验证（2026-10-19）

- 7.1-2：tsc 0 错误，69 文件 / 916 用例通过；B1 / B2 / B3 READY；build、verify-dist、diff check 通过。新增 10 个用例、改写 1 个（WS 重启不再放弃），逐项回退源码确认会失败。
- 两次 `npm pack` 一致：258 个文件、630,125 bytes，SHA-256 `135e07b2413f0f29ab0fb6887443f0e624836e666f8220ad606a72c630bcfe1b`，npm shasum `3799cddc24999866e25d0114879d50ec75f05166`。
- 未重跑隔离安装（本版不涉及打包内容清单、配置 schema 与依赖）；真实企微客户端未验收；生产未部署。

### 3.0.0-16 发布验证（2026-10-11）

- 7.1-2：tsc 0 错误，68 文件 / 906 用例通过；B1 / B2 / B3 READY；diff check 通过。新增 4 个用例修复前全部失败。
- 两次 `npm pack` 一致：258 个文件、628,032 bytes，SHA-256 `76cb69987b5e8427581836859a832017cc070b89b1dfbce71c2e448714103929`，npm shasum `ae0ad431f241b13858bc9ee316241172f68cbf97`。
- 未重跑隔离安装（本版不涉及打包内容、配置 schema 与依赖）；真实企微客户端未验收；生产未部署。
- `npm run upstream:check`：官方 HEAD 仍为 `3b1cbe3`，npm `2026.9.15`；`@wecom/aibot-node-sdk` 1.0.7；`@wecom/cli` 最新 1.3.4，继续锁定 1.2.0。

### 3.0.0-15 发布验证（2026-10-02）

- 7.1-2（Node 24.21.0）：tsc 0 错误，68 文件 / 902 用例通过；B1 / B2 / B3 READY；diff check 通过。每项修复都配有敏感性用例（逐提交回退源码验证）。
- 两次 `npm pack` 一致：258 个文件、627,106 bytes，SHA-256 `6f99af51e6ad027511cc971da1ef3354510955eb5490b3d8e76f61c637d31ff8`，npm shasum `621a57104aa6f572b94385310fa410e0c757926b`。同日先发出的两版 3.0.0-15 包（`cbe00b28…a0a43`、`c8df0cec…07665`）已取代。未发布的 3.0.0-14 候选包（SHA-256 `0b071fdc…cf3f1`）已作废。
- 7.1-2 隔离安装：`plugins install <tgz>` 不需要额外参数；双账号生产形状配置 `config validate` PASS；`plugins inspect --runtime` 3.0.0-15 / loaded / diagnostics=[]；`channels list` 两个账号均 enabled。未启动网关；真实企微客户端未验收。

### 3.0.0-13 发布验证（2026-10-01）

- compat（9.7 基线 + 7.1-2 底线，Node 24.21.0）：两版 typecheck PASS、各 66 文件 / 886 用例 PASS，无类型补丁；`reply-orchestrator.test.ts` 打乱顺序亦通过。B1 / B2 / B3 READY，diff check。
- 两次 `npm pack` 一致：258 个文件、621,970 bytes，SHA-256 `c127afd128f450450399c3623b14f775c39a81ef84a624d3aabd69f6b39372b8`，npm shasum `c4772d2a05f7211e2962a102ed20018e884d4fad`。
- 9.7 隔离安装：本地 tgz 必须加 `--force --accept-capabilities`；双账号生产形状配置 `config validate` PASS；`plugins inspect --runtime` 3.0.0-13 / loaded / diagnostics=[]（需 `allowConversationAccess`）；`channels list` 两账号均 enabled。未启动网关；Windows 实机受核心 DataCloneError 阻断，未验收。

### 3.0.0-12 发布验证（2026-09-29）

- 现网验收：account=knowledge，`message` 工具主动发送「提示语 + ```json 卡片」，收到可点卡片。
- tsc 0 错误；diff check；B1 / B2 / B3 READY。全量 Vitest 在 Node 24.21.0 下 66 文件 / 880 通过（Node 22.22.2 下 8 个真实 dispatcher 用例因 OpenClaw 拒绝其内置 SQLite 失败，main 同样失败）。
- `npm run compat:check -- 2026.7.1-2 2026.9.4`（Node 24.21.0）：两版 typecheck PASS，各 66 个文件 / 880 个用例 PASS（9.x 沿用 file-access-runtime 类型 shim）。
- 两次 `npm pack` 一致且等于验收包：258 个文件、622,196 bytes，SHA-256 `9a2478641d4a42fcbb0e6f34086098a771960a109d5ce83649bb406b344deea4`，npm shasum `2c0b7ca34984e7bdaaf8b430137dafae1f6c0ec4`。
- 7.1-2 隔离安装（Node 24）：`config validate` PASS（含 `bot.proactiveTemplateCards`）、`plugins inspect --runtime` 3.0.0-12 / loaded / diagnostics=[]。

### 3.0.0-11 发布验证（2026-09-12）

- 重新发布（含 2.-11 现网修复）：定向 357 个通过；tsc 0 错误；全量 Vitest **threads pool** 单 worker 66 文件 / 869 通过（此前该命令下 media「expands ~」必红，已修）；media.test.ts 在 forks pool 下 6 / 6 亦通过。
- `npm run compat:check -- 2026.7.1-2 2026.9.3 2026.9.4`：三版 typecheck PASS，各 66 文件 / 869 用例 PASS（9.x 沿用 file-access-runtime 类型 shim）。
- build / verify-dist / B1 / B2 / B3 / diff check PASS。两次 `npm pack` 指纹一致：258 个文件、619,879 bytes，SHA-256 `58d506ea8a862169b55ece0d1a178d00c7e49fce8c6f389c920bbb560c3dfb1a`，npm shasum `bb1784ee1dfea6823dd097a077133d15b16a206a`；包内无测试或凭据。首次 3.0.0-11 包（SHA-256 `c45edf1f…fec04`，仅审核跟进）已被取代，未部署。
- 7.1-2 隔离安装：空配置装 tgz → 把生产形状 `channels.wecom` 合并进安装器写的配置 → `config validate` PASS、`plugins inspect --runtime` 3.0.0-11 / loaded / diagnostics=[]、`channels list` 两账号 installed、configured、enabled。未启动网关；真实企微客户端未验收。

### 3.0.0-10 发布验证（2026-09-12）

- 媒体/回复定向测试 303 个通过；完整 Vitest 66 个文件、865/865 测试通过（单 worker）。
- 发布前重新执行两版兼容性：2026.7.1-2 和 2026.9.3 均 typecheck 通过，各 66 个文件、865 个测试通过。并行运行时 9.3 曾出现万条步骤快照耗时 1.078 秒的既有性能断言，保留原阈值后在隔离工作区单文件复跑为 320ms；未调整断言或超时阈值。
- 新增 deferred 双附件成功和失败提示回归；完整测试不等同于真实企微附件送达验收。
- 本轮 source 定向测试 250 个通过；Git diff check 通过。包 SHA-256：`c04dc248744733c12d854588e3be64ef778cc4fa3e539387e9180b322ba6fad3`；两次 pack integrity 一致，258 个文件、618,789 bytes。临时状态目录的 7.1-2 隔离安装 config validate、runtime inspect 和双账号 channels list 均通过；tgz CLI 解包曾受 120 秒环境超时影响，已用显式解包等价校验。

### 已完成（3.0.0-8，2026-09-09）

- OpenClaw 2026.7.1-2 / 2026.9.3：各 typecheck PASS、66 个文件/862 个测试 PASS；定向/高风险 356 个测试 PASS。
- build / verify-dist / B1 / B2 / B3 / diff check PASS；升版后的版本一致性与 Markdown 测试 37 个 PASS。
- 重复打包 SHA-256 一致；258 个文件，617,997 bytes，解包大小 2,336,140 bytes，无测试、node_modules 或凭据文件。
- 包 SHA-256：`488029e1b0092d1e2a9736436cd1fdd007bd7a5932d6c58e553fe183c2220598`。
- OpenClaw 2026.7.1-2 临时状态目录安装本地 tgz 成功；双账号嵌套 Bot/Agent、遗留顶层键配置 `config validate` PASS，`plugins inspect --runtime` 为 3.0.0-8 / loaded / diagnostics=[]，`channels list` 两账号 configured、enabled（假凭据，未启动网关）。安装阶段出现一次 ESM 加载竞态提示，独立进程运行时检查正常；`npm-pack:` 元数据入口不兼容和沙箱依赖下载失败分别通过本地归档路径、授权联网安装解决。
- 本次未部署生产；真实企微客户端渲染待验收。

### 已完成（3.0.0-6，2026-09-05）

~~~text
OpenClaw: 2026.7.1-2 与 2026.9.1（npm run compat:check，两条线各一遍）
Vitest: 65 / 65 files，827 / 827 tests（两条线数字相同）；单独运行时 monitor.integration「Inbound Image」偶发一次
        「WeCom runtime not initialized」竞态（3.1 s 后 spy 未被调用），复跑 0.6 s 通过——高负载下的既有抖动，不动断言
typecheck: 两条线 PASS（9.1 由 compat 脚本为 file-access-runtime 补类型 shim；本版起 media.ts 已不再 import 该子路径）
npm run build / verify-dist: PASS
B1 / B2 / B3: READY（reply.ts 只加了两行日志）
git diff --check: clean
npm pack 两次: SHA-256 一致
现网安装（Windows，OpenClaw 2026.7.1-2，手动换目录）: 用户确认工作正常（2026-09-05）
现网 MEDIA: 发文件: 用户确认正常（2026-09-05）——2.7.260-26 起的「说文件发了没到」闭环
隔离安装（7.1-2，真实 v1 包复现锁死 → 手动换目录到 3.0.0-6）: PASS（装 v1 → 放入生产形状配置，config validate 报 6 处 additional properties，与现场一致 → 保留 node_modules 换入 3.0.0-6 → Config valid；plugins inspect 报 3.0.0-6、diagnostics 为空；channels list 两账号 configured、enabled；网关启动，两账号 Bot WS 与 agent-callback 均 started，凭据为假故 853000 属预期）
~~~

本版新增的复现用例：media.test「accepts a file addressed through a symlinked root」「refuses a symlink inside a root that points outside every root」「expands ~ the way the send-media skill shows it」。3.0.0-5 新增：`src/config/production-shape.test.ts`。2.7.260-26 时代的用例清单与负载提示仍然有效：

- long-task-progress「死窗后的收尾…」、gateway-sim 五条收尾 / 推送用例、media.test 白名单两条、dynamic-agent.roster.test、openclaw-sdk-imports.test、reply-orchestrator 与 inbound 的运行时上下文围栏用例、internal-runtime-context.test。
- 机器忙时 fake-timer 套件会撞 30 秒墙钟（gateway-sim「carries real narration」并发时 68–110 秒、单跑 0.7 秒）。**不要为掩盖负载抖动修改生产 timeout 或用例断言**；先单 worker 复跑。
- 差分用例 media-directive-alignment 的反向证据：关掉 stripMediaDirectives → 78 处缺陷；围栏状态机退回布尔量 → 24 处；looksLikeMediaTarget 恒真 → 12 处。

### 包指纹

3.0.0-11（当前发布，重新发布后的包；未部署生产）：

~~~text
yanhaidao-wecom-3.0.0-11.tgz（仓库根目录，.gitignore 忽略）
size:        619,879 bytes
unpacked:    2,342,171 bytes
files:       258
npm shasum:  bb1784ee1dfea6823dd097a077133d15b16a206a
SHA-256:     58d506ea8a862169b55ece0d1a178d00c7e49fce8c6f389c920bbb560c3dfb1a
~~~

3.0.0-6（现网在跑）：

~~~text
yanhaidao-wecom-3.0.0-6.tgz（仓库根目录，.gitignore 忽略）
size:        616,564 bytes
unpacked:    2,331,363 bytes
files:       257
npm shasum:  aa85234d321c7e31e3a4334e27b906ad02be03a8
SHA-256:     19067674616b127d9942026a30516b5c76d29b451f95395888ef64c19998f627
~~~

3.0.0-5（含 MEDIA 文件丢失缺陷，不要装）：

~~~text
yanhaidao-wecom-3.0.0-5.tgz（仓库根目录，.gitignore 忽略）
size:        615,778 bytes
unpacked:    2,329,171 bytes
files:       257
npm shasum:  92baa5e046a54b7760222b57caaf76ba48362842
SHA-256:     ed2b491c8b893934f64926b2198b6b4e57f94a3432de5888e9710e1fbcb6a4de
~~~

重复打包字节一致；包内无测试文件、无 node_modules、无凭据文件；新增 THIRD_PARTY_NOTICES.md 与 UPSTREAM_BASELINE.json 随包发布。已撤回的 3.0.0-v1（9870de68…）/ 3.0.0-v2（b51570cd…）包不要安装。

全量命令：

~~~bash
npm run compat:check            # 2026.7.1-2 + 最新稳定版：typecheck + 全量 Vitest 各一遍
npx vitest run --pool=threads --maxWorkers=1 --minWorkers=1
npx tsc --noEmit
npm run build
npm run verify-dist
node scripts/patch-wecom-markdown-table.mjs --check
node scripts/patch-wecom-long-message.mjs --check
node scripts/patch-wecom-b3-merge-thinking.mjs --check
git diff --check
~~~

### 审核 agent 应重点复跑

~~~bash
npx vitest run \
  src/runtime/reply-orchestrator.test.ts \
  src/app/account-runtime.test.ts \
  src/transport/bot-ws/reply.test.ts \
  src/transport/bot-ws/gateway-sim.test.ts \
  src/transport/bot-ws/long-task-progress.test.ts \
  --pool=threads --maxWorkers=1 --minWorkers=1
~~~

重点测试名称：

- does not spin zero-delay timers while a frozen status ACK is in flight
- does not rearm frozen status after supersede while its ACK is in flight
- keeps an expired callback claim on recurring push without reviving its frozen stream
- does not claim a visible preview is complete when OpenClaw defers the final
- keeps long tasks alive when timeout-frozen status updates expire before final delivery
- delivers every long-final chunk after a task runs longer than ten minutes
- 死窗后的收尾：答案正文随推送出门时不再押着「长任务处理中」的状态尾巴
- closes an ACK-untrusted bubble without its clock once the answer went out as a push
- pushes new body text every 20 seconds once the window is dead while steps keep the minute grid
- keeps streaming a long answer into the bubble up to the frame budget

测试机负载较高时，fake-timer 套件可能超过默认墙钟预算；不要为了掩盖环境抖动修改生产 timeout。先隔离单 worker 复跑并记录断言类型。

## 8. 与官方实现的对账结论（2026-08-29 完成，下轮不必重做）

对照 WecomTeam/wecom-openclaw-plugin，HEAD 3b1cbe3（2026.8.17，最后一次功能提交 34452cd 于 2026-08-17）。
本轮拿到了官方**完整 TypeScript 源码**（15,627 行），此前只有 npm 包里的 dist。

- CLI 层：argv / const / credentials / locate / process-output / tool 与官方逐函数比对一致。常量全等（45s / 30s / 3s+3s / 64KiB / 5min）；CLI_RESIGN_CODES 含 853000 而 auth init 自身报 853000 绝不重试的**不对称**已落地；stdio ["ignore","pipe","pipe"]（非 TTY，cli 才走 --bot-id/--secret 直连）正确；禁用集、--config-dir/--home 拦截、目录 0700、(botId,secret) 指纹隔离、全局串行、5 分钟熔断全部一致。本 fork 在官方之上多了 secret 脱敏、endpoint 裁剪、allowAuth、via 标记。
- Skills：16 个目录与官方同名同内容。差异共 8 个文件且全部有意保留——wecomcli-preflight/SKILL.md 是**必须**的适配（本插件 ID 是 wecom，官方是 wecom-openclaw-plugin），其余 7 个只差行尾空白，本 fork 做过行尾空白规范化，逐字回同步会让 git diff --check 常红；已确认那些空白只影响人类渲染，模型读原始 Markdown 无差异。**不要再把这 8 个文件当作漏同步。**
- 媒体阈值：图片/视频 10MB、语音 2MB、文件 20MB，与官方 const.ts 完全一致。
- 多账号 fail-closed：resolveWecomAccount 对未知账号 ID 返回 createMissingResolvedAccount，resolveCliBot 随即因缺 botId/secret 抛错，不会回退到第一个账号。
- MCP → CLI 兜底路由：msg→message、schedule→calendar、doc→doc/sheet/smartsheet/smartpage/media 正确；mail 与 CLI 顶层命令同名，不需要别名。模型可控的 category 走不通 auth init（被 assertSafeArgv 拦下）。
- file-type 依赖：官方用它做魔术字节嗅探，其 openclaw-compat.ts 明写这是 SDK 缺 detectMime 时的**回退**。本 fork 直接用 SDK 的 detectMime（两条线都导出），能力等价，不引入该依赖。
- openclaw-compat.ts：官方用于跨 SDK 版本探测导出。本 fork 的做法不同：只用两条线都存在的子路径，静态守卫加 compat 矩阵，不做运行时探测。
- 上游同步度：官方 git HEAD 之后没有我们未同步的功能提交。
- 2026-10-01 复核：git HEAD 仍是 3b1cbe3；npm 有 **2026.9.15**（未推送到 git），dist 与 8.17 相同，只改了 `wecomcli-doc`（已移植，见 2.-13）与 `wecomcli-sheet`（已移植；新建表格需要生产机有 Python + openpyxl，维护者已确认）。`check-official-updates` 只看 git，发版前另用 `npm view @wecom/wecom-openclaw-plugin` 复核。官方对 OpenClaw 9.x 零适配。社区 PR #188（`turnAdoptionLifecycle`）不移植，原因见 2.-13。`@wecom/cli` 1.3.x 不升级：1.3.0 给 CLI 加了读写沙箱（只能访问工作目录 + 系统临时目录），我们以私有状态目录作为 CLI 工作目录，agent 工作区文件会被拒绝；另外 1.3.0 修了遥测携带 JSON 载荷原文的隐私问题。升级需先重新设计 CLI 的工作目录。**2026-10-01 用户决定保持 1.2.0（精确锁定）**。以后要升级的前提：1.3 沙箱的可读写范围固定为「进程 cwd + 固定临时目录（Unix `/tmp`，Windows `LocalAppData\Temp`，刻意不读 TMP/TEMP）」，配置目录一律拒绝，且**没有任何环境变量或参数可以扩展**（见 wecom-cli 源码 `crates/wecom-cli/src/config.rs` 的 `pinned_temp_dir`，以及 e2e 用例 `sandbox_paths/002`、`008`）。唯一可行的做法是让 `runCli` 以会话的 agent 工作区为 cwd（工具上下文 `OpenClawPluginToolContext.workspaceDir`，7.1-2 与 9.7 都有），并核对入站附件的落盘位置是否在 cwd 或固定临时目录之内。
- 2026-10-02 复核：git HEAD 仍是 3b1cbe3，npm 最新仍是 2026.9.15。逐项对照官方运行代码后补齐了多附件、附件下载失败降级（含超时配置）、正文不带加密 URL、`auth_change_event` 说明、Windows `~\` 路径（见 2.-15）；不跟进的项及原因同见 2.-15。
- 2026-12-10 更正（`@wecom/cli` 1.3.x 沙箱）：上文「agent 工作区文件会被拒绝」不准确。`runCli` 的 cwd 是 `resolveCliStateDir()`（`OPENCLAW_STATE_DIR` 或 `~/.openclaw`），状态目录内的工作区与附件仍可访问，只有状态目录和系统临时目录之外的文件会被拒（1.3.4 实测 `893006`，1.2.0 不检查路径）。升级前要查生产各 agent 的 `workspace` 路径；另注意 1.3.x 下载默认落到 cwd（状态目录根下）。升级收益是遥测不再携带 JSON 载荷原文。
- 2026-12-10 复核：git HEAD `2b8c84e`，npm `2026.10.30`，`@wecom/cli` 1.3.4，SDK 1.0.7。合并与不合并的清单见 2.-19。
- 2026-09-02 对账 YanHaidao/wecom（origin）自分叉点 b4e297a 起的 25 个提交：Bot WS 车道没有必须补的修复；已移植 0d85ccb（Agent 车道字节切分）与 b28611d（1100ms 分片节流）；markdown.format 系列是 Agent 车道新功能、Bot WS 不需要；上游对 2026.8.x 零适配。
- 2026-09-05 对账上游 `v3.0.0`（133773f）：它是以官方 2026.8.17 为主线的整体重建，不是增量。取了治理层三件（THIRD_PARTY_NOTICES、UPSTREAM_BASELINE、upstream:check）；未取的及原因见 changelog/v3.0.0-5.md 第三节（官方车道、schema 严格化、setup contract、wecom diagnose、结构化日志）。要再取时逐项评估、单独立项，不整树替换。

## 9. 模板卡片真机测试步骤

卡片能力在 2.7.260-21 新增。渲染与点选后就地更新**已在真机验证通过**；2.7.260-22 修的「选择结果送回 agent」这一段仍待真机复验。

1. 装包：把 tgz 复制到本地 NTFS 再 `openclaw plugins install "npm-pack:<本地路径>"`（映射盘/NAS 会触发 archive changed during validation）。
2. 确定性触发：直接要求模型原样输出一个卡片 JSON 代码块（见下），不要依赖它自行判断该不该发卡片。
3. 期望：聊天里出现**一张卡片**而不是一段 JSON 文本；代码块之外的文字作为普通回复单独到达。
4. 交互：点选项并提交，卡片应就地更新——控件禁用、提交按钮变「已提交」、选中项打勾。
5. 看日志关键行：`[wecom-card] sent account=… cardType=… taskId=…`、`[wecom-card] updated account=… taskId=…`。

失败形态与含义：

| 现象 | 含义 |
| --- | --- |
| 气泡里是裸 JSON | 抽取没生效。检查 card_type 是否是那 5 个合法值之一；不合法的代码块按设计**保留在正文里**。 |
| 气泡停在「📋 正在生成卡片消息...」 | 这一轮被 OpenClaw deferred，卡片没走到 final。属于遮罩的正常终态，不是卡片 bug。 |
| 卡片发出但点了没反应 | 查日志 `[wecom-card] update-skipped … reason=not-in-cache`：卡片缓存在进程内，网关在「发卡」与「点击」之间重启过就找不到原卡片。官方同样如此。 |
| 点选后 agent 回「已收到 … 事件」 | 2.7.260-21 的缺陷，已由 -22 修复。若在 -22 之后仍出现，说明 describeTemplateCardEvent 没拿到 selected_items，抓一份原始事件帧。 |
| 点选后 agent 回复里选项显示成 `b` 而不是「饭」 | 卡片缓存缺失（进程重启过），按设计退回原始 id，不是 bug。 |
| 正文出现「⚠️ 有 N 张卡片消息发送失败。」 | 卡片被企微拒绝。同一行日志 `[wecom-card] send-failed` 有原始错误。 |
| 日志有 `send-skipped … reason=missing-<field>` | 模型给的卡片缺核心字段（button_list / checkbox / select_list），插件补不出来，按设计不发。 |

**主动发卡（3.0.0-12 起）**：`message` 工具正文里放同样的 ```json 代码块即可；成功的日志是 `[wecom-outbound] Sent Bot WS template card … taskId=…` 与 `sendText:path-bot-ws-card`，返回 `bot-ws-card-<task_id>`。只看到 `sendText:path-bot-ws` 而没有卡片行，先查正文里有没有围栏（textLen 比带围栏的长度少约 12）。

注意企微要求收到 template_card_event 后**5 秒内**回复才能更新卡片，排查更新问题时先看这条链路有没有被别的耗时操作堵住。

## 10. 下一步与停止条件

### 现在不要做

- 现网 CLI 被坏插件锁死时（2026-09-05 的 3.0.0-v1）：不要跑 `openclaw doctor --fix`（会把配置改成 v3 扁平形状，本车道读不到凭据），不要先停网关，不要把插件备份留在 `extensions\` 里（duplicate plugin id）。按 changelog/v3.0.0-5.md 第五节手动换 `extensions\wecom` 目录内容，网关不停机先 `config validate` / `plugins inspect` / `channels list` 自检再重启。该流程已在 7.1-2 隔离目录用真实 v1 包演练通过。
- 不要重置或覆盖当前工作区改动。
- 不要把 devDependency 从 2026.7.1-2 挪走；新版 OpenClaw 用 `npm run compat:check <版本>` 验证，不换基线。
- 未获授权不要打 tag 或推送远端。

### 下一版发布时（需要用户明确批准）

1. 更新 package.json 与 src/version.ts（version.test.ts 会对账）；版本 `3.0.0-<构建号>`。
2. `npm run compat:check`（生产版 7.1-2 的 typecheck + 全量 Vitest；需 Node ≥ 22.22.3；工作区在 ~/.cache/wecom-openclaw-compat/，删目录即刷新）/ build / verify-dist / B1 / B2 / B3 / diff check。
3. 打包并记录指纹，重复打包校验 SHA-256 一致；用临时 OPENCLAW_STATE_DIR + 生产形状配置做一次隔离安装（先用空配置 `plugins install <tgz绝对路径>`（7.1-2 不需要 9.7 的 `--force --accept-capabilities`）；再把 `channels.wecom` **合并**进安装器写好的 openclaw.json——它带 `plugins` 注册与 `meta`，整文件覆盖会让 `channels list` 报 no configured chat channels → `config validate` → `plugins inspect wecom --runtime --json` → `channels list`）。子进程 npm 需要 `NPM_CONFIG_USERCONFIG=<空文件>` 绕开本机 allow-scripts 键。本机 npm 元数据格式与 7.1-2 的 `npm-pack:` 解析不兼容，直接安装本地归档无需该入口。
4. 创建 released/<完整版本号> tag，只推 fork（git@github.com:liny90626/wecom.git），绝不推 origin。

### 改 reply.ts 时必看

B1/B2/B3 三个门禁脚本用**字面量匹配**校验硬化不变量。不只是重命名——**给被匹配的
调用加一个实参、或把它换行排版，同样会让门禁变红**。已经踩到两次：

- 把 const outboundText 改名成 composedOutboundText → B2 NOT_READY。
- 给 markFinalDelivered(currentFinalDeliveryKey, { peerDedup: … }) 加 isError 实参并
  换行 → B3 NOT_READY。

两次都选择改回原样、把新逻辑挪到别处（后者把「错误不是最终结论」的策略放回
deliver 的调用点，markFinalDelivered 保持成纯去重原语），**没有去改门禁脚本**。
门禁是防止硬化语义被无意识改掉的，为了让它变绿而放宽它就失去了意义。

改动这些位置前先跑：

~~~bash
node scripts/patch-wecom-markdown-table.mjs --check
node scripts/patch-wecom-long-message.mjs --check
node scripts/patch-wecom-b3-merge-thinking.mjs --check
~~~

高负载下每个脚本要跑几分钟（内部会跑构建与聚焦测试）。

### 本机 npm 12 的 allow-scripts 拦截

`~/.npmrc` 里有 Claude Code 安装器写入的 `allow-scripts=@anthropic-ai/claude-code`，npm 12.0.1 对任何项目级 `npm install` 报 `EALLOWSCRIPTS: --allow-scripts is not allowed in project-scoped installs`，`compat:check` 下载新版 OpenClaw 工作区时会撞上。不要动用户级配置；在该次命令前设 `NPM_CONFIG_USERCONFIG=<空文件>` 绕过即可（2026-09-12 装 2026.9.4 工作区就是这样做的），工作区装好后脚本会跳过安装步骤。隔离安装脚本同样带上这个环境变量。

### Windows 包安装排障

如果再次看到：

~~~text
archive changed during validation
Also not a valid hook pack
~~~

机制（2026-09-12 核对 7.1-2 的 `@openclaw/fs-safe/archive` `stageArchiveFileForExtraction`）：解包前对源文件做三次 stat——按路径 `lstat`、打开后按句柄 `fstat`、再按路径 `lstat`，`sameFileIdentity` 要求三者 `ino` 相同、`dev` 相同（win32 允许一方为 0），否则抛这句错误。这一步在读取任何字节之前，**与包内容无关**，同一个 tgz 复制到本地 NTFS 就能装，正说明如此。映射盘 / 同步盘 / WebDAV 上，刚落盘或尚未被客户端缓存的文件，路径 stat 与句柄 stat 常给出不同的文件索引；同一路径上放了几小时的旧包能装、新拷的包装不上，差别在文件状态不在包。CLI 会先按插件包、再按 hook pack 各试一次，所以日志里两行 Extracting。

先独立验证 tarball 的 SHA-256 和解包内容；然后把包复制到本地 NTFS，再执行：

~~~bash
openclaw plugins install "npm-pack:<local-package-path>"
~~~

不要仅凭这两行 fallback 文案判断 tarball 已损坏。
