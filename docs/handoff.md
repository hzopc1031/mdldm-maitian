## 2026-12-05 X 自帖回评审阅版本核对

Codex 在独立工作树 `codex/x-review-stable-version` 处理自帖回评批次 `f7dac074`。Google Docs 短期版本标记变化触发了暂停，Drive 修改时间和可见稿件仍一致。另有一条名单回评已经公开核实，旧工作台终态仍为 unknown，导致自帖发送的全账号检查无法继续。此次检查范围为自帖审阅、两条回复流程共享的公开核验证据及原批次续办。

## 2026-12-05 小红书专用 Chrome 标签回收

Codex 在 `codex/xhs-tab-lifecycle` 修复 18787 小红书工作进程创建的标签回收。工作进程记录本次新建标签编号，结束时直接向 Chrome 关页，主服务在进程退出后复查并兜底。预览保留已绑定编辑页，已确认定时和明确释放预览时回收程序创建的原编辑页。待核对提交继续保留原页面和提交回执。

北京时间 08:42 部署 `57a4a51`，18787 的 PID 从 29777 切到 55121，9333 Chrome PID 65056 保持运行。重启前后 26 张表一致，备份在 `data/l1-local-accounts/backups/hub-before-xhs-tab-lifecycle-1796431357868.db`。独立与既有回归共七组通过。

积压标签从 73 个降至 57 个，关掉 16 个有平台回执且复核为空的后台编辑页。保留所有登录页及输入、归属或提交状态待核对的页。08:44 用 12 月 4 日晚间原稿只读核验时，Chrome 仍报 `Runtime.evaluate 超时`，本轮新标签已自动关闭，原有 57 个标签编号及原提交文件保持一致。独立新建的空白页也出现同类读回失败，确认新增标签的回收生效，浏览器读回仍待恢复。 [执行证据](../../evidence/xhs-tab-lifecycle-20261205/执行记录.md)

08:47，旧 Chrome PID 65056 在新窗口对照期间退出，9333 短暂停止监听。沿原专用资料目录启动 Chrome 158.0.8127.108（PID 55717），空白页读回恢复。Chrome 启动时请求恢复上次会话，实际仅打开 1 页，旧窗口与未提交表单的输入没有经本轮确认恢复。沿 12 月 4 日两篇原稿执行只读 `verify`，用时约 4–6 秒，均核实为 `creator_published`。临时标签全部回收，原提交凭证摘要一致。18787 无重启。 [恢复证据](../../evidence/xhs-renderer-recovery-20261205/执行记录.md)

## 2026-12-04 X 名单短评遇到旧版帖子

Codex 在独立工作树 `codex/x-list-edited-version` 处理名单双重核验。08:47 的回复记录 `0189b176-c8a3-4b6e-8733-0a63e0e46906` 在提交前停止。原帖页面显示已有新版，原生回复框未出现。 [原目标](https://x.com/cgnot996/status/2128646968255606835)

同一账号复查时，X 在目标帖标出了新版链接，详情页和原生弹窗都没有旧版的回复框。读回原记录，只有一次提交前失败，提交意图为空。

名单脚本在正文补读和提交前复核时识别这条提示，将旧版 ID 跳过。新版需要作为独立候选核对。已用真实旧版和另一条正常主帖验收，评论专项、旧版回归、串内回复回归及三组仓库自测通过。08:55 在执行锁和专用 Chrome 均空闲时原子替换名单脚本，麦田服务持续运行。 [执行与验证记录](../../evidence/x-list-edited-version-20261204/执行记录.md) [本机脚本补丁](../../evidence/x-list-edited-version-20261204/reply-task.patch)

## 2026-12-03 X 名单短评主帖复核

18:28 的名单短评回复了 Leaf 的更正帖。此帖先作为单张卡片出现，随后同一详情页补出了它的上级帖子。X 公开回复已经出现，麦田原记录 `7afc99bf-7e26-4d7b-9162-02eb57a25039` 因原帖关系不符保留 `unknown`。Codex 在独立工作树 `codex/x-list-thread-preflight` 复核名单发送前对主帖的判定。 [排查与验收](../../evidence/x-list-thread-preflight-20261203/执行记录.md)

名单脚本等同一份主帖正文及会话证据持续通过 3.5 秒后再使用它。详情页一旦载入可见会话上级，即将该条排除。18:36 使用同一专用账号的空白标签验证更正帖被排除、实际原帖可通过。隔离回归覆盖父帖延迟出现、合法主帖及明确回复标签。评论专项与三组仓库自测通过。

19:08 在独立工作树 `codex/x-list-public-reconciliation` 核对旧记录对名单排队的影响。沿同一公开回复核实作者、全文、直接父帖、实际原帖和发布时间后，名单台账可记录已经发生的公开操作，并结束该条本地尝试。麦田的原记录继续反映原帖关系不符，其他未知或暂停记录继续阻止后续发送。 [续办记录](../../evidence/x-list-public-reconciliation-20261203/执行记录.md)

19:11 本机沿同一公开链接完成名单台账核对。19:13 已实测续办另一篇主帖并取得正式发送回执。 [本轮公开回复](https://x.com/pursuit66666/status/2128447419398668707)

## 2026-12-03 X 自帖回评审阅时间戳

批次 `f15aa0b7` 的 Drive 修改时间在登记后从 09:00:01.639 同步到 09:00:03.529（北京时间），两值均早于 09:00:18.173 的草稿可阅时间。Docs 版本及内容一致，原批次在发送前被误标为 `drive_change`。

自帖的 `sync-review <批次ID>` 可在同一 Docs 版本、正文及留言链接核对一致、原文件夹和两边会话核验完成、无批注及无待确认发送时校正这种差异。仅接受严格向前且不晚于原可阅时间的 Drive 时间戳。保留原审阅窗口及暂停记录，真实编辑、批注和用户异议继续暂停。校正后发送仍走 `send-reviewed` 的最新核对。 [执行与恢复记录](../../evidence/x-self-review-sync-20261203/执行记录.md)

## 2026-12-03 X 主帖内嵌回复框

13:27 的名单短评停止于空白弹窗校验。被引用的卡片只有媒体和时间，和此前含正文的卡片不同。Codex 在 `codex/x-list-replies` 优先使用主帖详情页同一单元格内的原生回复框。逐次确认原帖链接、作者、原样正文、发布时间和唯一回复按钮。内嵌编辑器不满足核验条件时使用既有弹窗。两条真实主帖均验证空白框和提交前目标限制，评论自测及三组仓库自测通过。 [复现脚本](../../evidence/x-root-inline-reply-20261203/probe.mjs)

13:31 在 18787 部署 `526d207` 并读回账号配置和 26 张表。13:33 沿原记录恢复名单短评，核实原帖关系及公开回执。 [公开回复](https://x.com/pursuit66666/status/2128361843253248366) [部署与核验](../../evidence/x-root-inline-reply-20261203/执行记录.md)

## 2026-12-03 名单短评故障恢复

用户授权在原 `drive-ai-x` 名单阶段主动排查、修复、验收并安全恢复。沿原回复记录检查提交意图和公开回执，确认未提交且目标仍在 30 分钟内，才恢复原记录。平台登录或挑战、授权变更等确需本人处理时告知用户。

12:49 失败记录 `f342d6db-6f65-4e6b-bc03-14d0254a14bb` 的引用卡片在回复弹窗中多渲染了 X 媒体链接。Codex 在 `codex/x-list-replies` 识别这个完整的原生链接控件，继续逐字比对其余正文和引用状态链接。两条真实引用主帖的空白回复框核验通过，评论自测和三组仓库自测通过。12:58 在 18787 部署 `9ddd062`。13:02 系统代理恢复访问 X，13:04 沿原回复记录完成发布并核实公开页。 [公开回复](https://x.com/pursuit66666/status/2128354525165892078) [排查与部署记录](../../evidence/x-list-auto-recovery-20261203/执行记录.md)

## 2026-12-03 X 引用帖下的回复弹窗

12:07 的列表短评在提交前停于目标核对。X 的弹窗把被引用内容放在主帖预览的同一个 article 内。Codex 在 `codex/x-list-replies` 以原帖页匹配的引用作者、发布时间和可见正文识别引用卡片，再通过原生按钮展开并逐字核对主帖。相同原帖的空白弹窗通过验证，评论自测和三组仓库自测通过。 [现场复现](../../evidence/x-reply-quote-preview-20261203/probe.mjs)

12:28 在 18787 部署 `469ac36`，PID 30503 切至 34236。26 张表与账号配置回读一致。上线后从原目标和普通配图帖都核实了空白回复框。原短评在复扫完成前超过 30 分钟，原记录只有一次提交前失败。 [部署与复核](../../evidence/x-reply-quote-preview-20261203/执行记录.md)

## 2026-12-03 「ai高价值」列表回复

用户确认「ai高价值」列表短评当轮直接发送。原 `drive-ai-x` 每 20 分钟先扫描列表，经本机 `--list stage`、`--list send-direct <批次ID>` 依次暂存和发出。原帖在暂存和发送前均须处于最近 30 分钟，每轮最多 5 条，相邻发送间隔至少 10 秒。首次实发在提交前发现 X 原生回复弹窗两种预览格式。修复版已在两个真实空白回复框，通过唯一目标、全文背景、作者及时间验证。自帖通知回复走原 Drive 审阅。 [执行记录](../../evidence/x-list-replies-20261203/执行记录.md)

11:42 在 18787 部署 `910d2c4`，配置及 26 张表回读一致。11:42 和 11:44 两条短评经麦田直发并从公开页面核实。第一次在提交前失败的短评沿原记录恢复。旧审阅批次的三条列表原帖均已超时，已退出待发。 [黄小木下的回复](https://x.com/pursuit66666/status/2128334133739090342) [Leaf 下的回复](https://x.com/pursuit66666/status/2128334466754265252)

同日将列表扫描改为同轮重试。检查到占用或只读读取超时时，首次尝试后间隔 15 秒最多重试 3 次。等待期间释放本次锁，每次尝试前重新核对互斥状态。11:12 真实补扫读到 6 篇候选，已写入 3 条回复草稿。仿真覆盖占用和超时恢复、连续失败后的重试上限，以及登录、限频和验证错误退出。 [重试验证与草稿记录](../../evidence/x-list-replies-20261203/执行记录.md)

初版在 `codex/x-list-replies` 为 @pursuit66666 接入带 Drive 审阅的每轮列表检查。用户确认使用「ai高价值」列表并确认 X 的书面批准覆盖主动自动回复。本机脚本与通知回复共用执行锁，两个来源分别保存批次。

北京时间 10:58 用 `reply-task.mjs --list scan` 在真实列表读到 15 张卡片，筛出 8 篇时效合格的候选。30 分钟边界、原帖 ID 校验、列表 5 条上限、通知回评 10 条上限、审阅门槛及三组自测通过。运行脚本已部署，`drive-ai-x` 已读回为启用，每 20 分钟依次执行列表、发帖和自帖回评。列表短回复规则已同步到工作区及 Drive 迁移备份。本次实测至列表读取。 [部署与验收记录](../../evidence/x-list-replies-20261203/执行记录.md)

## 2026-12-02 X 引用卡片附带下一层链接

Codex 在独立工作树 `codex/x-quote-composer-link` 修复原生引用卡片的正文校验。X 的引用弹窗可能在目标帖正文后显示一段下一层引用的链接。只有目标帖的完整原文与卡片正文相符，并从原帖确认下一层引用作者后，才允许这一段 X 状态链接。普通发帖、图片上传和发布回执规则沿用原流程。[现场排查](../../evidence/x-quote-composer-nested-link-20261202/排查记录.md)

发布准备、多账户、平台规则、发布状态和工作台离线自测通过。18:33 在授权账号的真实空白引用弹窗核实同一个被引用帖子，修复版通过校验。[验收记录](../../evidence/x-quote-composer-nested-link-20261202/)

18:35 将 `5b6f6d3` 部署到 Mac 的 18787，PID 从 97844 切至 79415。备份前后 26 张表一致。账号配置、X 账号和小红书既有记录均读回。18:37 沿原稿记录恢复 Codex 额度重置稿，核实原样正文及原生引用卡片后归档。18:38 队列剩余 3 篇，定时任务继续按原间隔运行。[已发布帖子](https://x.com/pursuit66666/status/2128075983148458186) · [备份和回执](../../evidence/x-quote-composer-nested-link-20261202/验收回执.json)

## 2026-12-02 X 续聊最多四轮

Codex 在独立工作树 `codex/x-reply-round-limit` 实施 @pursuit66666 的通知回复上限。沿当前留言的祖先链累计本号已发回复，手动和定时回复都计入，原帖从 0 轮开始。分支共享分叉前的回复，各自往后计数。已有 4 条本号回复的后续留言在扫描和逐条提交前跳过，链条不完整的先留待核实。

旧候选补查会话，已登记的审阅稿保留原文档并在发送前复核每条留言。已提交的记录沿原回执核对。通知专项、隔离批次测试和仓库三组自测通过。[部署与验证记录](../../evidence/x-reply-round-limit-20261202/执行记录.md)。

## 2026-12-02 X 原生草稿首测范围

Dot 依据 X 官方网页帮助，将独立的 AI 仅存草稿脚本收窄到普通文字帖（280 加权字符），未改麦田平台的发布或长帖路径。真实 18787 预检无写入，隔离提交模拟与回归通过。Mac 标准应用目录与 PATH 未查到 Egg，进程列表读取受限，Egg 实际接入仍待证；未调用 Egg、存真实稿、重启或改原排期。见[入口说明](x-agent-draft.md)。

## 2026-12-01 评论只回复最近三天

@pursuit66666 只回复最近 72 小时的留言，以这条留言本身的 X 发布时间为准。旧原帖下的新留言和对本号回复的续聊都按同一规则处理。通知回查、暂存和实际发送前都会核对时效。等待审阅时过期的条目跳过，其余沿用原批次和审阅文档。已提交但还没有确定回执的记录继续核验。

`drive-ai-x` 已写入同一规则，每轮最多 10 条。运行脚本下次启动时会识别旧的 24 小时回查记录，重新覆盖最近三天。线上脚本随本机运行数据迁移，专项测试、部署副本和点数记录见[本地核对记录](../../evidence/x-reply-72h-20261201/执行记录.md)。

## 2026-12-01 X 评论单批上限

@pursuit66666 的通知回复从新批次起每轮最多发送 10 条，候选不足时按实际条数拟稿。Codex 已同步更新本机 `reply-task.mjs` 和启用中的 `drive-ai-x` 定时任务。已有 5 条的批次沿原 Drive 文档继续审阅。每 20 分钟运行一轮，发帖与回复串行，相邻回复至少间隔 10 秒，草稿审阅满 20 分钟。若发送过程中核对记录过期，重新核对文档、批注和两个会话，再续办同一批剩余条目。

隔离测试验证了 10 条可整批登记审阅、第 11 条被拒绝，三组仓库自测通过。下次定时运行先续办已有批次。运行脚本迁移时随本机运行数据复制，见[变更和验证记录](../../evidence/x-reply-batch-size-20261201/执行记录.md)。

## 2026-12-01 选题三选一 → X 原生草稿

Dot 新增 [三选一＋X 仅存草稿入口](x-agent-draft.md)、示例与专项自测。运行中的 Mac 麦田 18787 返回 v4，真实只读预检通过；专项及三组仓库自测通过。脚本默认只预检，实跑显式传指定账号且固定 draft，核对原稿 ID 和未发布回执。未在 X 实际存入草稿、没有重启服务或修改原定时任务；下一步等用户给试用账号与三个候选（或确认试用样题），并以实际 Egg Agent 本机入口验证交接。

## 2026-12-01 X 历史通知漏回

@pursuit66666 切换到通知来源时，首次只读取最近五个视口，其后遇到已知位置就折返。12 月 1 日 20:43，Codex 从全部通知读到 48 条帖子卡片，与账号的麦田回执核对后，发现 10:41 至 11:13 有五条尚未进入新队列。13:46 关于备用线路的留言被列入跳过记录，单独打开详情已核实为自帖留言，页面未见本号回复。

在独立工作树 `codex/x-notification-history` 修正通知读取。首次及每隔十二小时回查最近二十四小时可见通知，停机较久时延伸至上次完成时间。历史读取遇到已知 ID 继续向前，页面仍在加载时保留未完成状态。达到本轮深度上限则保留时间边界，下轮扩展范围。两次回查之间依旧读取新增通知，现有草稿和发送记录按留言 ID 续办。专项回归及三组仓库自测已通过。运行脚本随本机运行数据迁移，前后副本与实测位于[本地核对记录](../../evidence/x-notification-history-20261201/)。

20:50 本机已用新脚本读回 59 张卡片并核实 13 条旧留言。逐条检查发现其中两条在 X 已有本号直接回复，其余 11 条恢复排队。最早五条已保存到原生 Drive 文档，下一轮继续核对文档同步并登记审阅。参见[本轮实测和待办](../../evidence/x-notification-history-20261201/执行记录.md)。

21:07 按用户十张手机截图逐条核对 37 条留言。26 条已在 X 回复详情核实作者、正文和直接上级。截图中的 4 条在 20:58 登记的审阅批次，另外 7 条排队。图 1 中 Zzz 的 23:23 续聊于 11:17 拟稿时被主动跳过，本次已按具体 ID 核实并恢复。以后核查漏回反馈时，同时对照已发回执、审阅批次、待回复和跳过记录，并从公开回复链接核对直接上级。[十张截图逐条核对](../../evidence/x-notification-screenshots-20261201/逐条核对.md)

## 2026-12-01 X 视频引用卡片核验

ScreenBench 稿在北京时间 19:13 发布。X 把播放按钮放在引用卡片里，旧队列核验器因此记录 `unknown`。Codex 在 `codex/x-quote-video-readback` 修正本机只读核验。含播放控件的卡片须在作者栏匹配引用账号、控件属于视频播放器，且打开卡片本身后到达指定帖子。19:21 沿原工作台记录读回全文、三张自有配图和目标引用，核对原稿 SHA-256 后完成 Drive 归档。两组卡片夹具各十三例和仓库三组自测通过。[公开原帖](https://x.com/pursuit66666/status/2127722698638049597) · [核验与迁移记录](../../evidence/x-quote-video-public-readback-20261201/执行记录.md)

## 2026-12-01 X 从通知发现回复

@pursuit66666 的评论任务从 X 网页的“全部通知”读取带公开留言链接的帖子卡片，按留言 ID 去重，已读通知也参与。常规读取至上次记录的位置并重叠一屏，历史读取遵循上方的回查范围。打开详情核对自有原帖及直接上级。经通知发现的手发原帖可在自己的详情页核实后单独登记。

通知模式上线时每批最多五条，现行上限见[单批上限](#2026-12-01-x-评论单批上限)。Drive 审阅二十分钟，相邻发送至少隔十秒。原批次和轮查候选留有本地快照，旧候选在通知出现并通过上下文核验后重新参加审阅。定时任务 `drive-ai-x` 的评论阶段使用运行脚本的 `scan`。运行脚本迁移时随 `data/l1-local-accounts/x-replies/` 保存。Codex 在 `codex/x-notification-replies` 完成测试，真实通知卡片和留言的原帖关系均已读回。[本地验证记录](../../evidence/x-notification-replies-20261201/)

## 2026-12-01 X 评论补扫

本节记录改用全部通知前的历史流程。Codex 在独立工作树 `codex/x-reply-scan-more` 调整了评论轮查。经麦田发布且已归档的原帖，与从账号主页发现并登记的手发原帖，一起按台账轮查。台账无帖龄上限，主页扫描覆盖可见范围内最多六个视口。

常规 `scan` 返回首组实际找到的候选及能否补扫。适合回复的留言不足五条时，用 `scan-more <首次扫描 ID>` 继续扫下一组最多五篇，跳过同轮扫过的原帖。使用补扫返回的扫描 ID 和合并后的候选暂存，轮查位置保留到下一轮。定向扫描只查指定原帖。每批五条上限、逐条至少十秒、Drive 审阅二十分钟沿用既有流程。独立夹具和五组仓库自测通过。运行脚本随本机运行数据迁移。[本地记录和前后脚本](../../evidence/x-reply-scan-more-20261201/)

## 2026-12-01 X 评论会话加载

Codex 在独立工作树 `codex/x-reply-context-wait` 排查到期未发出的第三方复跑续聊。原评论回执确认在提交前止于「未从可见会话确认原帖关系」。旧发送器一看到目标就停止等待，可能漏掉稍后加载的原帖。新发送器在打开编辑框前有界轮询完整会话，始终核对原帖和目标。离线模拟验证延迟回读可以继续、错误原帖始终停止。专用 Chrome 只读复查时能直接读到完整会话。[本地验收记录](../../evidence/x-reply-context-wait-20261201/)

原定时任务在审阅即将到期的三分钟内同轮等待，仍要求审阅满二十分钟及最新的文档和聊天核对。新草稿允许在同轮等 Drive 修改时间同步至多一分钟。

14:13 部署 `640b5f1`，18787 PID 从 95882 切至 97844，8787 为 56009。数据库备份前后 26 张表相同，原生引用契约读回。 [执行记录](../../evidence/x-reply-context-wait-20261201/执行记录.md)

## 2026-12-01 X 原生引用

Codex 在独立工作树 `codex/x-native-quote` 排查引用链接重复。旧 Drive 暂存把 YAML 的 `quote_url` 拼进正文，X 可能同时显示尾链和卡片。新版麦田通过 `input.quoteUrl` 单独接收目标。浏览器打开目标详情，点击原生「转贴」菜单中的「引用」，校验引用卡片后才填写正文和上传图片。

验证器要求新原生引用的正文与稿件一致、独立卡片指向指定帖子。历史带尾链的台账按原规则核对。普通帖、配图顺序和 Drive 源文件归档操作沿用原流程。真实编辑器已读回引用卡片、两段测试正文及两张自带图片。发布与归档的正式回执由下一条获授权的队列稿验证。[本机 API](publish-api.md#x-原生引用) · [验收记录](../../evidence/x-native-quote-20261201/)

13:24 部署 `a319ce1`。18787 PID 从 90993 切至 95882，8787 为 56009。数据库备份前后 26 张表一致。定时任务、队列暂存与核验器已切换，正式契约读回 `xNativeQuote`。 [验收记录](../../evidence/x-native-quote-20261201/执行记录.md) · [数据库备份位置](../../evidence/x-native-quote-20261201/deploy.log)

## 2026-12-01 X 编辑框核验故障恢复

Codex 在独立工作树 `codex/x-compose-recovery` 排查 10:05 的 Claude Code 稿。原准备记录停止在 `open-new-editor`，发生在填写正文、上传附件及提交之前。重新打开专用 Chrome 后，首页可读到正确账号，发帖页有一个可用的空白弹窗编辑器。原失败未留下能区分身份和编辑框两项检查的证据。

首次发布因身份或编辑框未能核实时，`retryFailedAt` 允许在当次本地证据确认停在 `open-new-editor` 后按明确授权沿同一稿件恢复一次。仍走正式发帖流程。四组自测通过。部署和实际原帖核验见[执行记录](../../evidence/x-compose-recovery-20261201/)。

12:00 部署 `d61f604`，18787 PID 从 59071 切换到 90993，8787 为 56009，重启前后 26 张表核对一致。12:00:49 沿同一准备记录发布，公开页核实全文和三张图，12:01:45 完成 Drive 归档。 [公开原帖](https://x.com/pursuit66666/status/2127613866859487573) · [数据库备份位置](../../evidence/x-compose-recovery-20261201/deploy.log)

## 2026-12-01 X 二次回复

Codex 在独立工作树 `codex/x-reply-followups` 为 @pursuit66666 的自有原帖增加回复分支轮查。每次扫描从对应原帖下已核验发送的回复及页面可见的本账号回复中轮查一条分支。候选要在自己的详情页显示同一原帖和准确的直接父回复，并携带上一条回复的链接和文字供拟稿。后续回合按同一方式发现，发前重新核对关系。与原帖的首轮留言共用候选队列、每批五条上限和 Drive 审阅。

三组仓库自测、续聊识别、X 只读和评论队列自测通过。运行脚本为本机 `data/l1-local-accounts/x-replies/reply-task.mjs`。迁移时随现有运行数据保留更新版脚本与轮查位置。[本地备份和验证记录](../../evidence/x-reply-followups-20261201/)。

11:16 实扫 5 篇原帖、5 个回复分支，核实了两条真实续聊。选出一条保存到 [Drive 审阅稿](https://docs.google.com/document/d/1KJ-HhRf3jy3fTMPQ3RFaHSFL0cwo0XsHPf84BgwA41Q/edit)，正文和目标链接已读回，等 Drive 修改时间同步后登记审阅。原 `drive-ai-x` 已加入续聊拟稿规则，继续每二十分钟运行。两个工作台进程未重启。

## 2026-12-01 X 图文引用核验

本机 Drive 队列核验器识别引用卡片中指向相同 X 状态的照片链接。链接比对 16 例和规定三组自测通过。沿原工作台记录补验了昨晚 Claude 稿件的全文、三张图和引用，08:44 完成原 Drive 文件归档。08:47，按用户指定顺序实发 Claude Code v2.1.333，核实正文、配图及发布时间后归档。[Claude Code 原帖](https://x.com/pursuit66666/status/2127565126715032010) · [本地证据与核验器前后版本](../../evidence/drive-x-quote-photo-20261130/执行记录.md)

四周年稿按用户要求在 `queue` 中标记为 `held`，正文完整保留。Orca 留言前次未能核实会话关系而延后，复核后重新进入 Drive 审阅，最早 09:04:54 可发。18787 PID 为 59071，8787 PID 为 56009。

## 2026-11-30 X 公开主页批量读取

Codex 在独立工作树 `codex/x-read-profiles` 新增 `POST /api/x-read/profiles`，复用只读身份核验和浏览器互斥，最多读取十个公开主页。返回每个用户名的粉丝数、关注数和蓝 V 标记，抓不到的指标返回 `null`。调用方可从契约发现端点和限额。[X 只读接口说明](x-read-api.md)

北京时间 18:07 将提交 `e88c8f7` 部署到 18787，PID 54906 切至 59071，8787 仍为 PID 56009。备份为 `data/l1-local-accounts/backups/hub-before-x-read-profiles-1796033261570.db`。已用一条真实请求读回 `mingzi206`、`leaf_sanren` 的三个指标，HTTP 200。规定的三组自测和 X 只读回归通过，部署和查询后 26 张表逐表一致，Chrome 与共享锁已释放。[执行记录](../../evidence/x-read-profiles-20261130/执行记录.md)

## 2026-11-30 X 热门搜索

Codex 在独立工作树 `codex/x-search-top` 为 `POST /api/x-read/feed` 增加 `search_top`。新来源原样传递 `query`，核验所选「热门 / Top」标签，按页面顺序返回与 `search_latest` 相同的字段。最新搜索仍裁掉查询两端空白并按发布时间降序返回。[X 只读接口说明](x-read-api.md)

北京时间 15:47 在 Mac 的 18787 部署提交 `cddfcff`，服务由 PID 21586 切至 54906，8787 仍为 PID 56009。备份为 `data/l1-local-accounts/backups/hub-before-x-search-top-1796024857526.db`。15:48 从 `@pursuit66666` 槽位查询 `from:pursuit66666 Meetup since:2026-11-14`，HTTP 200 返回两条，旧帖在新帖之前。规定三组自测及 X 只读回归通过。重启和真实查询后 26 张表逐表一致，浏览器和共享锁已释放。调用方可从契约发现新来源。[执行记录](../../evidence/x-search-top-20261130/执行记录.md)

## 2026-11-30 X 原帖中的裸域名核验

12:07 的 CIRG 帖子在 X 已发布，旧版核验因平台把两个 `cirg.org` 渲染为带协议与换行的短链接而给出 unknown。修改限本地 Drive 队列的 `verify-original.mjs`。对实际重定向到同一根域名的锚点，允许还原为正文中省略协议的域名，并仍要求全文、作者、时间、媒体和引用精确核对。定向夹具额外验证了其他域名、非根路径、查询参数及正文改变均无法通过。

12:10 沿原 Drive 文件和原工作台记录补验公开原帖，确认引用并归档，未重新提交。三组规定自测均通过。运行器前后版本保存在[本地验收目录](../../evidence/drive-x-bare-domain-20261130/)。[已核验原帖](https://x.com/pursuit66666/status/2127253076952395982)

14:27 的 Gemini 云端 Linux 图文同时有裸域名和完整帮助链接，触发 X 的多链接分块渲染。核验器现在在同一份 DOM 副本还原两类已解析短链接，逐一验证重定向并比较全文。混合夹具及三组规定自测通过。14:29 在原记录核实正文和一张配图，14:30 完成 Drive 归档。 [已核验原帖](https://x.com/pursuit66666/status/2127288373434024433) · [本地运行器前后版本](../../evidence/drive-x-mixed-links-20261130/)

## 2026-11-30 手动发布的 X 帖子纳入评论轮查

Codex 在独立工作树 `codex/x-manual-post-replies` 维护 @pursuit66666 的评论任务。正常扫描用同一专用 Chrome 读取已确认账号主页的可见原帖，将未收录在 Drive 发布台账中的自有原帖存入本地 `data/l1-local-accounts/x-replies/manual-posts.json`，和已归档原帖按链接去重后一起轮查。回复、转发和其他账号原帖不进入手动发布台账。主页采样每次最多六个视口，X 未显示的历史原帖不保证都能发现。扫描前后的浏览器互斥、每轮五篇和评论审阅规则继续由原任务执行。`scan <原帖 URL>` 可以优先核对已登记的指定原帖，并保留正常轮查位置。

北京 09:16 正式定向扫描通过，浏览器退出且锁已释放。[杭州 Grok Meetup](https://x.com/pursuit66666/status/2126921244692131860) 的 5 条留言进入同一批 [Drive 审阅草稿](https://docs.google.com/document/d/16jSSrXTpZqBtQYR8fr9bCDKiYqFlRoPXMsez3W1q1e8)，已登记 20 分钟窗口，核验时尚未发送。浏览器同时识别到另一条未在发布台账的原帖。扫描专用模块、规定的三组自测和 X 只读隔离回归通过。Codex 原有合并任务已更新，无需重启服务。迁移时随 `x-replies` 运行数据保留手动台账和现有草稿状态。[本地运行脚本备份和变更](../../evidence/x-manual-post-replies-20261130/)。

## 2026-11-29 X 多账户只读接口

Codex 在独立工作树 `codex/x-read-api` 增加 `/api/x-read/*`，复用已绑定的 X 浏览器槽、可见身份校验及麦田平台操作互斥。调用前读取 [X 只读接口说明](x-read-api.md)，按契约选择已登录的独立槽。

北京时间 19:03 完成部署，18787 最终 PID 为 21586，8787 仍是 PID 56009。两次重启前后各核对 26 张表，最终备份为 `data/l1-local-accounts/backups/hub-before-x-read-1795950204103.db`。`@sukicode` 实测读到原帖的回复和直接父对象、主页总帖数、指定帖指标，以及推荐、关注、搜索最新、名单四种信息流。确认忙时返回 `409 BUSY`，复用 Chrome 时只清理自有标签，测试前后的发布、评论和账号记录一致。八组回归通过。 [执行记录](../../evidence/x-read-api-20261129/执行记录.md)

## 2026-11-29 X 评论链接卡片核验

Codex 在独立工作树 `codex/x-comment-link-preview` 修复 X 评论的只读发布核验。真实回复的末尾链接被 X 渲染为外链卡片，旧核验只读正文，导致首条已发但仍为 `unknown`，同一审阅批次后 4 条等待。新核验要求可见正文精确匹配、同一回复只有一个卡片短链且其重定向目标精确匹配，再按原有规则核对账号、发布时间、原帖与直接父评论。沿原评论记录补验，成功后再继续既有审阅批次。见 [执行记录](../../evidence/x-comment-link-preview-20261129/执行记录.md)。

18:01 本机部署后，18787 的 26 张表通过重启前后校验，两只 X 账号及 Seawake 的 26 条稿件均从原端口读回。18:02 经原接口把同一回复补验为 `sent`。18:04 结束原审阅批次并核实另外两条回复已发送，两条会话关系暂无法确认的回复留待后续复核。

## 2026-11-29 X 发帖填写超时

Codex 在独立工作树 `codex/maitian-x-prefill-recovery` 核对 Antigravity 原稿。浏览器记录在 `fill-text` 停止，麦田捕获 `CDP 超时：Runtime.evaluate`。发布起点必须在点击前写入，原执行没有走到该步骤。工作台回执为 `unknown`，Drive 队首因此阻塞下一篇，评论阶段继续运行。Chrome 未回应的环境原因未确认。

X 专用账号仅在首次填写超时、当次编辑器记录证明未提交时，释放 Chrome 后沿同一稿件、准备记录和账户恢复一次。历史记录可通过现有 `retryFailedAt` 入口恢复。提交已开始、证据不完整或第二次失败时继续保留 `unknown`。变更限 X 发布恢复，建立原稿和评论规则沿用原流程。见 [发布接口](publish-api.md#x-首次发布的单次恢复)。

北京时间 07:42 在本机部署，18787 从 PID 80979 切至 92517，26 张表的重启前后摘要一致，8787 仍是 PID 56009。规定自测、X 多账号及发布/评论服务回归通过。独立旧版评论浏览器自测使用 Windows 专用路径，Mac 上基线与改后均在路径检查失败。见 [执行记录](../../evidence/x-prefill-recovery-20261129/执行记录.md)。

07:43 沿原稿及原准备记录恢复一次，麦田回执为 `published`。独立核实 [Antigravity 原帖](https://x.com/pursuit66666/status/2126824300162511152) 的作者、全文及一张图，07:44 读回同一 Drive 文件已归档。Chrome 释放后启动评论扫描，未发现待回留言，结束后端口和锁均空闲。合并任务每 20 分钟的计划仍启用，Grok 是新的待发首篇。

## 2026-11-29 小红书审核详情

Codex 在独立工作树 `codex/xhs-moderation-detail` 增加 `verify` 与创作数据刷新时的审核详情回读。18787 由 PID 76231 切至 80979，备份和 26 张表核对见同级证据 `evidence/xhs-moderation-detail-20261129/deploy.log`。

00:41–00:42 用原午间稿实测两条正式入口均写入 `moderationDetail`，正文摘录与固化原稿唯一匹配。数据刷新共取得四条退审详情。创作中心只给图片缩略图时保留空图序。Gemini 日报脚本的缓存读回也已实测包含该字段。见同级证据 `live-http.log` 和 [Drive 手册](https://docs.google.com/document/d/1WRz8wnqzJj5MkX4Djr7hMuiki3XgHfrucm8WsxuTszU/edit)。

## 2026-11-28 小红书释放未提交预览

Codex 在独立工作树 `codex/xhs-discard-preview` 增加本地 `discard`。仅预览且无提交凭证的旧版变为 `preview_discarded`，释放档期并保留原稿及审计记录。四组自测及隔离 HTTP 通过，替换稿在同一分钟成功预览，旧版直接提交被拒绝。真实发布链路沿用原授权和回执校验。

18787 从 PID 73367 切至 76231，部署前后 26 张表摘要一致。23:24 正式接口只读确认 21:30 原稿为 `editor_verified`、同档 `-v2` 为 `checked`，原编辑页仍在，无提交回执。版本选择和提交待用户授权。备份与回归见同级证据目录 `evidence/xhs-discard-preview-20261128/`，调用方式已写入 [本地手册](xhs-gemini-handoff.md) 并同步 [Drive 交接手册](https://docs.google.com/document/d/1WRz8wnqzJj5MkX4Djr7hMuiki3XgHfrucm8WsxuTszU/edit)。

## 2026-11-28 小红书站内研究与高赞评论

Codex 在 `codex/xhs-preview-readback` 复用 9333 增加站内搜索和详情接口，以及自有笔记的评论样本。18787 从 PID 71167 切至 72727，备份与 26 张表核对见同级证据 `evidence/xhs-research-20261128/deploy.log`。

18787 正式接口实测「最多点赞」搜索返回 15 条及封面，详情读到正文、6 个话题、收藏数和 10 条排序评论。创作数据读取 Seawake 的 50 条笔记及原笔记的 1 条评论。原稿仍为 `editor_verified`，3 条旧稿仍为 `withdrawn`。使用方式见 [Gemini Neon 接手手册](xhs-gemini-handoff.md)，完整验收见同级证据 `evidence/xhs-research-20261128/live-http.log`。

## 2026-11-28 小红书定时预览回读

Codex 在独立工作树 `codex/xhs-preview-readback` 修复 `sw-2026-11-29-evening`。首轮图文验收已落盘，原稿页仍为 Seawake，另外 9 个编辑页的 DevTools 回读超时。改用有时限的原稿认领及原标签绑定。18787 从 PID 70469 切换至 71167，备份见同级项目证据 `evidence/xhs-preview-readback-20261128/deploy.log`，26 张表在重启前后一致。

22:19 经 18787 沿原 ID、摘要、标签与 5 张图实测，约 6.9 秒返回 `editor_verified`，定时时间回读为 2026-11-29 21:30（北京时间）。无提交记录，发布由获用户授权的 Gemini 接手。见同一证据目录 `执行记录.md` 与 `program-schedule-preview.png`。

最终复查发现原 Chrome 标签已关闭，关闭缘由未确认。允许同 ID、同摘要恢复预览，沿 5 张原图重建编辑页，并在操作定时前滚动到开关、核对可点击位置。22:41 用最终服务 PID 73367 复验，2.7 秒返回 `editor_verified`，真实编辑页再次读到 Seawake、5 张图和 2026-11-29 21:30。无提交回执。备份见同一证据目录 `deploy-final.log`，最终验收见 `final-acceptance.log` 和 `final-preview.png`。

## 2026-11-28 小红书档期核对与数据接口

Codex 在独立工作树 `codex/xhs-withdraw-analytics` 补充手动删除后的撤回核对、创作中心只读数据及自定义未来定时。此前三条撤回记录已在 18787 回读为 `withdrawn`。撤回核对沿原 ID，保留已有回执、档期互斥和专用 Chrome 归属校验。改动范围限小红书接口与其帮助文档。

## 2026-11-28 X 发帖与评论回复串行

把两个 20 分钟任务合到同一会话，每轮先排查或完成发帖及归档，释放专用 Chrome 后再处理评论。补发入口只接受已确认在进入编辑器前终止、无编辑器迹证的首次 X 发布。调用方提供这次失败的完成时间，并先核对公开主页。恢复沿用原稿、准备记录和账户，只允许一次。进入编辑器后的未知回执继续只读核验。

## 2026-11-28 Seawake 定时稿撤回

21:16（北京时间）在创作中心删除 CC Safety Net、主题风格、Vision Router 三条待定时笔记。每条都返回删除成功。新开笔记管理页完整读回全部 50 条，三个原 ID 均已离开列表，定时稿为 0。本地稿件和原账本保留。麦田的已撤回回执保留原 ID 并释放档期，平台记录未确认时继续占用。证据见项目根 `evidence/xhs-migrate-18787-2026-11-28/迁移记录.md`。

## 2026-11-28 小红书迁移至 18787

Codex 在独立工作树 `codex/maitian-xhs-gemini` 接入原 Mac 实测图文和平台定时能力。Gemini Neon 接手选题、成文和发布，选题由用户另行确定，保持北京时间 12:00、19:00、21:30。已提交的旧稿沿原记录核对。

变更范围为小红书独立接口、能力元数据和工作台运行互斥。共享 `/api/prep/posts` 写入契约和其他平台记录结构沿用现有模式。专用接口为 `/api/xhs/publishing`，人读页面为 `/xhs-publishing`。隔离验证覆盖图文快照、原档期防重复、授权、同 ID 核对和本机 HTTP。平台实发验收待后续获授权。见 [Gemini Neon 接手手册](xhs-gemini-handoff.md) 和项目根 `evidence/xhs-migrate-18787-2026-11-28/`。

## 2026-11-28 X 发帖回执修复

X 发帖只点击一次。优先使用本次成功提示里的公开链接，页面留在首页且提示无链接时，在新标签按账号、全文、图片数量及发布时间查找原帖。正文经 X 折叠或重排时，Drive 队列沿用独立原帖详情核验，将结果写回原稿。证据不足保持 `unknown`。公开链接写回只更新对应的 X 准备记录与关联状态，保留原操作历史。发布接口与状态结构沿用现有契约。

隔离测试覆盖了首页成功提示、直接原帖、主页兜底、错误作者、旧帖、重复候选及原记录补证。使用临时 SQLite 副本和本机 HTTP 复验 8 条历史已归档记录。同级项目证据见 [X 回执排查与修复](../evidence/x-publish-handoff-20261128/接手摘要.md)。

## 2026-11-28 Mac 新 X 账号首次登录

Codex 处理新增 X 账号在验证页停住的问题。两个实际账号均在各自的普通 Chrome 专用窗口由本人通过 X 验证，随后由麦田核验并绑定，页面均显示「已登录」。

Mac 上未绑定的 X 账号点击「登录账号」后，先打开普通专用 Chrome。进入 X 首页后可点「我已登录，核验账号」，也可以在专用窗口按 ⌘Q 退出。麦田在窗口退出后核验 X 首页的当前身份，并保存已确认的绑定。验证未通过时保留未绑定状态。原账号及已绑定账号仍走已有登录检查。

七组自测、普通 Chrome 启动参数的模拟检查和 18787 HTTP 验收通过。账号库备份为 `data/l1-local-accounts/backups/hub-before-x-manual-login-20261128-082147-219406.db`。18787 从 PID 21321 切换到 23800，已绑定的两个账号保留。8787 仍为 PID 2122。证据见同级项目目录 `../evidence/maitian-x-manual-login-2026-11-28/`。新增入口通过隔离验收，真实账号使用同一分阶段流程完成联调。

## 2026-11-28 本机 X 账号管理

Codex 修复了 18787 的 X 账号与采集入口。已核对两种失败回执，未配置的旧账号无法启动浏览器，托管账号的专用窗口在确认前关闭。账号页隐藏未配置的旧账号卡，并在托管账号卡直接显示失败原因。

误建且尚未绑定的 X 账号可以通过卡片上的「删除账户」移除。工作台在确认后删除相应槽位，专用 Chrome 资料目录保留。原账号、已绑定账号和操作进行中的账号受到保护。删除成功后，页面会清理对已删除账号的当前选择。

七组自测与隔离 Chromium 通过。实际页面在 1440px、390px 下验证，同时测试了确认弹窗、一次删除、保留已绑定账号及页面刷新。18787 账号数据库备份在 `data/l1-local-accounts/backups/hub-before-x-account-ui-20261128-074648-830600.db`。18787 从 PID 18416 切换到 21321，现有账号记录保留，8787 仍为 PID 2122。证据见同级项目目录 `../evidence/maitian-x-accounts-2026-11-28/`。真实 X 登录仍由本人在专用窗口完成，等待页面确认后再关闭窗口。

## 2026-11-28 Mac 开发分支接入

在独立工作树 `codex/maitian-l1-integration` 上，以 `l1-real` 的 `9314289` 为第一父提交，合入本机 `main` 的 `4a6423e` 和本机的 `doctor --only` 校验。L1 网页继续仅监听本机回环地址，启动日志只显示访问地址。网页冲突采用 L1 的界面和接口，飞书与知识站设置的旧系统页仍由原工作树提供。

新版保留本机发布助手的商店和本地加载逻辑，并接回 L1 的显式目录配置。视频预填扩展的打包脚本接受 `--plugin-dir`，可使用这台 Mac 上的发布助手 0.4.0 源码。文件读取和打包均在隔离环境验证。

Mac 隔离测试通过。Node 自测涵盖发布、X 多账号、回执状态、视频预填、鉴权和 `doctor` 参数。临时数据库与独立 Chromium 验证了工作台启动、1440px 和 390px 的页面及一次模拟 X 提交。证据见同级项目目录 `../evidence/maitian-l1-2026-11-28/`。现有 8787 服务仍从原工作树运行。此轮未迁移生产配置、数据库或浏览器会话，也未执行真实平台发布。

后续可在此分支迭代。真实发布联调仍需处理 Mac 上默认 X 账号的浏览器校验、小红书执行脚本依赖，以及两端的公开回执核对。

## 2026-11-27 19:06 原工作台HTTP服务恢复（X日常AI帖调用方）

本栏目正常19点读contract时127.0.0.1:8787连接拒绝10061，实时无监听；停服根因未核实。既有第一方codex-tasks/migration/Start-Maitian.ps1（位于父项目，非repo子目录）经PS/Node语法及路径核验后正常启动只HTTP的l1-web-server.mjs：LauncherPID6660、Node12408、ShowWindow0，contract v4/200及AI热点新闻等当前栏目读回。未停止原进程、改配置/数据库/权限、自启或零点自动化。随后本栏目X已发及外部回执ebe26d13-44a5-4654-83d6-87dd7208b45f核验通过；不称由工作台执行X。细证见D:/Ai Infra Tools/DeepSeek Harness/X日常AI帖/publish-jobs/hot-radar/2026-11-27/1900/execution-notes.md与workbench-start.json。以下零点任务消失调查结论仍有效。

# 交接文件（HANDOFF）

最后更新：2026-11-27（北京时间，原评论已公开并同ID只读补验sent；零点任务仍未恢复）。任何 AI 接手前先读本文件，再按文末「必读顺序」展开。

## 一句话现状

**2026-11-27 当前代码检查点（Codex，按Liu要求先提交）**：新账户显示窗口问题已定位但尚未修复：show-l1-browser.ps1的ValidateSet只含9340–9347，实际PS5调用以ParameterArgumentValidationError拒绝9410，UI误报暂未就绪。下一步扩展注册新槽端口并保留精确PID/profile验证，做真实空白独立窗口与既有回归验收。X继续已实测jf.x.com/onboarding/web/actions/finish_knowledge_check和api.x.com/1.1/flow/viewer.json均200但不推进，确切业务原因未证实。首轮14:43:40Z正常10分钟超时；第二轮14:45:54Z窗口关闭后结束，关闭者未核实；当前未绑定。没有提交/发布任何新内容。详细证据见根evidence/x-second-login-20261127/和evidence/show-account-window-20261127/。


**2026-11-27 新增X账户登录排查中（Codex）**：生活号槽x-6c4a2458a19795d39371ac08/9410未绑定，X账号确认knowledge_check点继续仍停原页；只读归属/脱敏状态已核，尚未证实原因。待本人尝试原生使用密码入口，AI不接触密码/验证码、不更换登录态、不重启或关闭当前窗口。证据[evidence](../../evidence/x-second-login-20261127/执行记录.md)。


**2026-11-27 22:05 原评论已公开并同ID补验sent（Codex）**：原ID d071adae-ee71-4323-b061-4cd2ebf7889b实际13:55:02Z已发，公开2126313854116474963作者/全文/root/parent核验通过；不能重发。修复提交页直接导航、候选未落盘及仅等新卡未等祖先的缺口；改独立自有标签完整核验并提供type:verify只读补验，unknown仍不能resume。五项回归/隔离Chrome通过，正式2692→6892、备份及上线前11表不变；随后通过正式verify沿原记录转sent，原3次attempts/提交意图/来源保持、其他10表不变，本轮没有发送。超时确切beforeunload/网络机制未证实。详见[执行记录](../../evidence/comment-verification-20261127/执行记录.md)。


**2026-11-27 21:50 评论回复框已修复上线（Codex）**：真实X嵌套dialog与预览time无链接导致旧核验始终失败；改为唯一编辑器、最近dialog，并以已核目标快照比对预览/背景全文、时间、作者及精确原链接，输入读回/提交前重复核验。真实@PeanutPair空白框focus:true、五项回归和隔离延迟/错目标等DOM通过；正式4372→2692，备份及11表/原记录完全保持。原ID d071adae-ee71-4323-b061-4cd2ebf7889b仍failed、mayHaveSent:false、2次尝试，本轮未输入/resume/发送；真实发送仍待原调用AI沿原ID续办。详见[执行记录](../../evidence/comment-composer-20261127/执行记录.md)。


**2026-11-27 21:23 评论no listener已修复上线（Codex）**：默认适配器原只连接，9336未监听即失败；现从本地x-publish公开配置精确匹配账户/profile/端口，复用或启动专用浏览器并强验PID，再用自有/home标签核账号。五项回归及真实只读@PeanutPair核验通过，自有标签关闭后9336仍200；正式19736→4372、备份及11表摘要保持，新contract.browserReadiness=reuse_or_start_dedicated。原ID d071adae-ee71-4323-b061-4cd2ebf7889b仍failed、mayHaveSent:false、无意图、1次尝试，未自动resume/发送，由原AI沿原ID继续。本轮未验证真实发送；浏览器先前为何退出未证实。详见[修复记录](../../evidence/comments-no-listener-20261127/执行记录.md)。

**2026-11-27 20:55 X评论接口和记录页已上线（Codex）**：AI选择账户/原帖/直接回复对象/正文，POST /api/comments enqueue请求发送；工作台持久排队、双层防重、校验身份/上下文并单次执行，成功须公开新评论全文/作者/父对象/原帖关系核验。unknown不重发，重启旧队列暂停。导航评论页支持关系、来源、状态、上下文快照和回执，可复制实时AI接入指令。六项回归、1422/522隔离UI及真实本地DOM测试通过；正式8772→19736，备份后原9表摘要保持、评论任务与请求均0，真实GET-onlyChrome页面渲染通过。尚未真实X实发验收、未发送评论，旧运行中AI不会自动改用接口；第二账户仍需用户登录，零点任务未恢复。接口见[comments-api.md](comments-api.md)，备份/测试/PS5辅助文件执行策略拦截详情见[执行记录](../../evidence/comments-20261127/执行记录.md)。

**2026-11-27 20:05 首页api未定义已修复（Codex）**：上轮独立board.html调用仅在mt.js定义的api/xAccountPicker，首页未加载，导致HTTP200但实际渲染失败。现抽为x-account-context.js，首页/内页共用；隔离Chrome首页先失败后通过，五组离线回归、桌面首页/数据页、窄屏522跨页多账户切换通过。正式GET-only新Chrome真实渲染ok:true、mutations:[]，已目视截图；HTML/静态200/no-store且源码一致，用户刷新即可。服务8772未重启、无正式数据/平台操作。评论模块依旧未开发；X多账户实现与真实第二账号待用户登录的边界保持。详细证据[首页修复记录](../../evidence/home-account-context-fix-20261127/执行记录.md)。

**2026-11-27 19:49 X通用多账户与发布必选账号已上线（Codex）**：用户自行新增账户，在独立窗口手动登录，以官方/home当前账号菜单绑定，账号不硬编码。登录/采集/粉丝/作品/发布归属隔离，旧default兼容。发布页每份可执行原稿必选已确认登录账号，选择→检查→固定目标→存草稿/发布；X fill必须accountId，后台拒绝空选、未登录/失效和目标不符，浏览器强验实际身份，unknown锁保留。13项回归及真实隔离Chrome桌面1422/窄屏522两组通过（最终平台执行mock）。正式两次备份更新12408→5320→8772，contract4新增xMultiAccount/requiredXFill；9张业务表行数/摘要完全一致，无新增正式测试数据。备份及证据见[执行记录](../../evidence/x-multi-account-20261127/执行记录.md)，接口见[x-multi-account-20261127.md](x-multi-account-20261127.md)。本轮无真实X登录/保存/发帖/评论；第二个真实账号待用户新增登录。评论可接现有浏览器自动化管理，模块未开发；零点任务未恢复。起始README及本页19:06外部补记保留，不并入本次提交。

**2026-11-27 零点任务消失根因已确认**：原automation是绑定旧会话01a1f8b8-b749-7410-a08f-8c299ef2f7da的heartbeat，11/23 10:02:03旧会话归档；安装中Codex26.1120.5083.0的handleArchivedThreadSideEffects→deleteArchivedHeartbeats→deleteAutomation会删除该会话定时。目录mtime同秒，原任务在toml和automations表均缺失，无迁移记录。原创建/更新成功回执、归档DB状态、业务事件日志、安装包静态代码及SHA256已交叉留证；未发现独立删除工具调用，不推断归档操作者。工作台只读旧ACTIVE标记而显示已启用，是第二个健康显示缺陷。详见项目根evidence/midnight-rootcause-20261127/原因结论.md、evidence.json、audit.mjs。11/26原因未明为历史。本轮按“去查明”只调查，未恢复/重建任务、反归档、补采、平台动作或重启。下一步若恢复，绑定当前保留主会话并核真实触发和结果；不能把恢复定义当采集成功，也不能只改旧标记。

**2026-11-26 21:35 零点采集核对**：用户截图X最近观测仍11/24。正式X最近成功为11/24 10:45手动更新；midnight报告仅目标11/21和11/22，X均失败，后续3个目标日无报告。本机实际automations目录没有旧id=automation定义，但data/l1-schedule.json仍ACTIVE，web.mjs只读旧标记而误报enabled；官方view仅渲染卡片，没有状态元数据。当前不能说零点正常执行，任务何时/为何缺失未证实。本轮仅诊断，未恢复/新建任务或补采，后续先核实官方任务状态和是否曾取消，避免重复恢复。详见项目根evidence/midnight-audit-20261126/核对记录.md、readback.json；历史“已ACTIVE”不是当前实况。

**2026-11-24 16:51 技术栈问答已核查**：DSH官方前端为React/TypeScript、Vite Web构建、CSS Modules与自有主题/控件、Zustand/Immer状态引擎、Cordis及typed UI Slots、HTTP RPC/事件流，桌面Electron。本机独立CLI安装包0.2.1-rc.5与官方master分开标注，未假定运行中桌面版本。详细依据及与当前原生JS工作台的差异见[DSH前端技术栈](dsh-frontend-stack-20261124.md)。仅分析/文档，无迁移、应用修改、安装、重启或平台动作；当前栏目修复状态如下。

**2026-11-24 10:46 管理栏目点击故障已修复（Codex，同会话）**：resize重复调用initPreparePage、重复绑定事件，同一点击展开后立即收起；隔离Chrome先失败后通过证明。WeakSet保证每个DOM根只初始化一次，新页面仍正常初始化。桌面1422/窄屏522 resize→新建→编辑→刷新→轮询保持通过，每场景恰好2次栏目写入（一创建一编辑）；三项必需回归及语法检查通过。正式/static/prepare-page.js返回200、与本地修复源码完全相同、Cache-Control:no-store，发布页200，现有页面刷新一次即可加载。维护脚本发现另一X采集运行而退出1，未停止或重启任何进程；本次前端静态文件已生效，无后端变更/数据库修改/平台动作，不需等采集或补重启。详见项目根evidence/column-click-fix-20261124/执行记录.md。此前“管理已验收”漏了resize场景，以本段修复结果为准；README与prep-xhs-draft既有改动保留。下一步：使用者刷新页面；本项无待实施项。

**2026-11-24 10:24 栏目管理已上线**：Liu新增「AI工具分享」，GitHub/Skill/工具/插件介绍归入。当前正式16行=新闻2、实战2、工具分享12（含保留测试记录）；改18条关联/原稿记录，内容和状态等摘要保持。栏目存在publish_columns，页面顶部“管理栏目”支持新建与编辑名称/说明，改名同步记录，revision防并发覆盖，重启不恢复旧名；AI和旧交稿均读取当前名单，不能再把两项/三项写死。正式20976→26956、v4/200，维护前一致性备份、五项回归及桌面1422/窄屏522真实表单验收通过。详见[栏目管理记录](column-management-20261124.md)及evidence/columns-tools-20261124/。没有平台动作，未覆盖README与prep-xhs-draft既有改动。后续若继续建设，先查contract.columns；旧两栏目段落是历史，不作为限制。

**2026-11-24 10:10 栏目统一已完成**：平台只定义「AI热点新闻」「AI实战详解」，通过contract.columns提供说明，AI按正文主旨精确选择；新原稿、元信息及旧单平台交稿均校验。现有页面16行已按内容整理为新闻2、实战14，含关联共25条底层记录，备份核对除栏目/审计/revision外完全保持，unknown不解除。新增本机type:columns仅变更栏目元信息并记录实际actor。栏目专项及4项相关回归通过，正式8787维护备份后20532→20976、v4/200。详见[本次栏目记录](columns-20261124.md)与项目根evidence/columns-20261124/。本会话只负责栏目，没有平台动作；既有README修改与prep-xhs-draft.mjs未覆盖。下一位AI先读契约columns，不再传AI新闻/每日AI精选等旧名。

**11月24日真实X发布补证**：原稿65dbca9d-75ec-4f67-ac9a-81f8db227fd0经正式HTTP `fill(mode:publish)` 单次发布成功，实际原帖2125013136176816253，独立只读核验全文/来源通过。但工作台回执误报unknown，已在同ID备注说明，禁止重发。执行证据见[本次记录](<D:/Ai Infra Tools/DeepSeek Harness/X日常AI帖/2026-11-24-工作台发布/执行记录.md>)。发布器等待location变为/status、延后只取body尾1000字，本轮/home未捕获成功提示；待完善成功回执与原ID只读核对收敛。本次未改代码、服务、配置、skill，未直接改库，未把unknown伪改published。以下“0条”和“未实测”为11月23日历史快照，不代表本轮实况。

2026-11-23 22:19 契约已改为可发布：`finalPublishPlatforms:["x","xhs"]`、`submit:true`、`fillModes:["fill","draft","publish"]`。接手时重新查接口，不用旧快照。

麦田工作台跑在 `http://127.0.0.1:8787`，`/api/prep/posts` 是唯一写入口；建稿必填栏目、计划时间、AI 来源。AI 用 `fill` 的 `mode` 决定：只填好留窗（fill）、存草稿（draft）或直接发布（publish，仅 X / 小红书）。公众号只能存草稿。库里现有发布记录 0 条（历史数据已于 2026-11-23 清理并留档）。

## 目录与关键文件

| 路径 | 作用 |
| --- | --- |
| `repo/` | 正式代码仓库（Git） |
| `repo/src/web.mjs` | 全部 HTTP 路由与写入口校验 |
| `repo/src/publish-posts.mjs` | v2 原稿模型：create/meta/update/generate/check/fill |
| `repo/src/publish-prep.mjs` | 平台执行层：检查、填写、存草稿、X 文包 |
| `repo/src/platform-rules.mjs` | 三平台字数/图片/封面规则（前后端共用） |
| `repo/src/prep-status.mjs` | 发布状态只读投影 |
| `repo/src/prep-agent.mjs` | AI 来源字段校验（codex/dsh/grok） |
| `repo/data/hub.db` | SQLite 正式库（已在 gitignore） |
| `repo/data/publish-prep/<id>/job.json` | 每篇平台任务快照 |
| `evidence/` | 验收证据、维护备份、清理归档 |
| `repo/docs/publish-api.md` | 接口契约与参数细节 |
| `repo/docs/ai-publish-prompt.md` | 可直接贴给外部 AI 的接入指令 |
| `repo/docs/publishing-status-20261123.md` | 发布入口按日进展 |
| `repo/docs/issue-register.md` | 正式问题台账 |

## 当前契约（v4）

`GET /api/prep/contract` 返回：`version:4`、`submit:true`、`finalPublishPlatforms:["x","xhs"]`、`publishPlatforms:["x","xhs"]`、`requiredCreate:["column","scheduledAt","actor"]`、`scheduledPublish:"recorded_only"`、`noteLimit:500`、`fillModes:["fill","draft","publish"]`。

写入口 `POST /api/prep/posts`，必须带 `Origin: http://127.0.0.1:8787`，仅本机 loopback，请求体 ≤128KB。

顶层字段白名单：`type,id,platform,platforms,input,actor,column,scheduledAt,note,mode`。顶层 `type:publish/submit` 仍拒绝；发布只能走 `fill` 的 `mode:"publish"`。

- `type:create`：必填 `column`（1–80 字）、`scheduledAt`（带时区 ISO、晚于当前时间、只记录不执行）、`actor`（`runtime` codex/dsh/grok，`grokbot` 为别名；`sessionId` 必须真实）。
- `type:meta`：只改 `column`/`scheduledAt`/`note`，至少一项。
- `type:update`：改完整平台版本（`platform` 可为 master）。
- `type:generate`：本机 Codex 按平台 skill 分平台改稿，202 仅表示启动。
- `type:check`：共用规则 + 本地 skill 离线检查；返回 `validation.ok`。
- `type:fill`：`mode` 必填，只能 `draft`（存草稿箱）或 `publish`（直接发布，仅 X、小红书；公众号会明确报错）。没有默认值，不传会 400。
- `input` 字段：`title,content,images,cover,topics,video,digest,caption,author,imagePositions,promotionReview`。

读接口：`record?id=`、`posts`、`bundle?id=`（X ZIP）、`asset?id=&platform=&index=`、`status`、`ai-prompt`。

## 平台边界（2026-11-23 实测状态）

| 平台 | 标题/正文/图 | 填写 | 仅存草稿 | 直接发布 |
| --- | --- | --- | --- | --- |
| X | 加权 280（premium 配置 25000）/ 无标题 / ≤4 图 | 填好留窗，`awaiting_user` | 支持，读到确认记 `draft_saved` | 支持 `publish`：点 Post 并读回 `/status/` 链接才算 `published`（**未实测真实发布**） |
| 小红书 | 20 / 1000 / 1–18 图 | 填好留窗，`awaiting_user` | 支持：填完关闭页面自动存草稿，`draft_saved`（2026-11-23 23:00 实测） | 支持 `publish`：调 `xhs-publish post --submit`，`submitted:true` 才记 `published`（**未实测真实发布**） |
| 公众号 | 32 / 50000 / 摘要120 / 作者16 / ≤20 图 | 仅存草稿 | 支持 | 不支持（skill 明确禁止发表），请求会报错说明 |

X 草稿验证：关闭编辑框 → 弹窗点「保存」→ 先读页面提示（saved to drafts / 已保存 / 草稿箱），没有再重开编辑框点右上角「Drafts」核对首行文字。两处都没有就记 `unknown`，不谎报。

**2026-11-23 22:11 实测通过**：测试稿 `5a18a6eb` 走 `check → fill(mode:draft)`，状态 `draft_saved`，核验方式 `drafts-panel`，@PeanutPair 的 Drafts「Unsent posts」里确有其文。证据：`evidence/x-draft-20261123/`（drafts-panel.png、x-editor.json）。踩坑记录：关闭后的确认按钮是 `[data-testid="confirmationSheetConfirm"]`，用 `[role="dialog"]` 文本匹配会漏；保存后页面不一定有 toast，必须用 Drafts 列表核验。X 草稿箱里现留 2 条【测试】草稿，待本人删除。

## 今天做过的改动（2026-11-23 晚）

2026-12-01 的 [X 评论会话加载](#2026-12-01-x-评论会话加载) 修复发送前等待会话关系的时序。

2026-12-01 的 [X 原生引用](#2026-12-01-x-原生引用) 将引用目标与正文分开。

2026-12-01 的 X 编辑框恢复条件见 [X 编辑框核验故障恢复](#2026-12-01-x-编辑框核验故障恢复)。
2026-12-01 的自有帖子续聊改动见 [X 二次回复](#2026-12-01-x-二次回复)。

2026-12-01 的队列核验修复和两条原帖归档见 [X 图文引用核验](#2026-12-01-x-图文引用核验)。

2026-11-29 的 X 安全恢复和正式验收见 [X 发帖填写超时](#2026-11-29-x-发帖填写超时)。

1. 建稿新增必填 `column`、`scheduledAt`、`actor`；新增 `note`（≤500 字）和 `type:meta`。
2. 发布状态页：栏目显示 + 按栏目筛选、备注展示、「复制 AI 接入指令」按钮与面板、`?ai=1` 自动展开。
3. 新增 `GET /api/prep/ai-prompt`，文本来自 `docs/ai-publish-prompt.md`，避免两份维护。
4. `fill` 增加 `mode:"draft"`：小红书走 `xhs-publish/scripts/save-draft.mjs`，公众号沿用原路径；X 也支持——填完关闭编辑框并保存，读到确认才记 `draft_saved`，未确认记 `unknown`。X 专用编辑器已启用（`browserExecution:true`），配置改前备份在 `evidence/publish-redesign-20261123/config-before-x-draft-*.json`。
5. 清理历史数据：先删 10 条缺栏目测试记录 + 2 条测试原稿，再按指示删剩余 10 条旧已发布 X 回执（已导出 `evidence/publish-redesign-20261123/removed-legacy-posts-*.json`）。当前记录 0 条。
6. 离线自测三组通过：`platform-rules-selftest`、`prep-status-selftest`、`l1-web-selftest`。
7. 2026-11-23 22:19 起 `mode` 增加 `publish`：X 由已验证编辑器填完后点 Post 并读回 `/status/` 链接；小红书调 `xhs-publish post --account ai --submit`，`submitted:true` 才记 `published`；公众号请求会明确报「只能存草稿」。契约改为 `submit:true`、`publishPlatforms:["x","xhs"]`，`Update-Maitian.ps1` 的启动后校验同步改为核对 `publishPlatforms`。真实发布尚未实测。

## 耗时（含 5–10 秒随机延迟）

- 公众号 1.5–2 分钟；小红书 2–2.5 分钟；X 1–1.5 分钟；三端同一篇约 4–5 分钟。

## 运维命令（Windows，仓库根执行）

```powershell
& 'D:\Ai Infra Tools\DeepSeek Harness\AI自媒体工作台\codex-tasks\migration\Start-Maitian.ps1' -Port 8787   # 启动
& .\scripts\Update-Maitian.ps1 -CheckOnly                                                                  # 只检查
& .\scripts\Update-Maitian.ps1 -Restart -Confirm:$false                                                    # 备份+重启
node scripts\platform-rules-selftest.mjs
node scripts\prep-status-selftest.mjs
node scripts\l1-web-selftest.mjs
```

`Update-Maitian.ps1` 会校验 8787 归属、任务空闲、做一致性备份（写入 `evidence/publish-redesign-20261123/hub-before-*.db`），只动 8787。

只读查库：

```powershell
@'
import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync('data/hub.db',{readOnly:true});
console.log(db.prepare('SELECT COUNT(*) n FROM publish_posts').get(),db.prepare('SELECT COUNT(*) n FROM publish_preparations').get());
db.close();
'@ | node --input-type=module -
```

## 硬规则（别违反）

- 不发布、不传 submit/密码/Cookie/token；`publish`/`submit` 直接 403。
- 状态 `unknown` 一律停手人工核对，不换 ID 重建、不重跑。
- 旧记录缺栏目/AI 来源时不猜填；缺就显示未记录。
- 写库前先备份；不要手动改 `data/hub.db` 之外的方式绕锁。
- 不要用其他端口/其他 profile 绕过专用窗口（9333 小红书、9335 公众号、9336 X）。
- 证据和结论写回文档，不把模拟测试说成真实发布。

## 待办与下一步

名单已恢复处理独立候选。18:28 的麦田旧回执保留原帖关系不符的状态，公开回复及实际会话关系已写入名单台账。 [旧公开回复](https://x.com/pursuit66666/status/2128436241360462037) [核对记录](../../evidence/x-list-public-reconciliation-20261203/执行记录.md)

按[通知回复流程](#2026-12-01-x-从通知发现回复)续办已登记的审阅批次。原任务每 20 分钟检查，在同一轮依次执行名单短评、发帖和自帖回评。解除时间戳误暂停后，以原批次的公开回复回执确认发送。

第三方复跑续聊原记录 `d66cc270-bb6b-4e97-acf6-4a71a8647f91` 保留。重新审阅原文后通过现有任务恢复。

随下一条获授权的 [X 原生引用](#2026-12-01-x-原生引用) 队列稿确认公开原帖及 Drive 归档。

本轮 [X 编辑框故障原稿](#2026-12-01-x-编辑框核验故障恢复) 已发布及归档，下一篇 Neon / Opus 继续按发帖间隔处理。
续办 [X 二次回复](#2026-12-01-x-二次回复) 的首份草稿。同步基线存于 [批次 311b90c3](../../evidence/x-reply-review-metadata-20261201/311b90c3-awaiting-drive-sync.json)。下轮读回同一文档后，按原审阅规则登记。

2026-12-01，四周年稿处于 `held`，收到恢复要求后再将它设回 `pending`。Orca 回复按既有审阅窗口和发送前核对流程接续。

1. 实测小红书 `mode:"draft"`：存草稿后到草稿箱核对，再决定是否加自动去重。
2. 决定 X 是否要接草稿（需账号核验方案），目前不支持。
3. 可选：小红书版本出现 URL/裸域名时判检查不通过（目前只在 skill 侧 strip）。
4. **最新晚间改动**的桌面/390px视觉验收需核对；11:33改版和15:50公众号修复阶段已经有相应截图验收，不将其整体记成从未做过。证据见项目根 `evidence/publish-redesign-20261123/最终回报.md`、`wechat-fix-回报.md`。
5. 公众号原路径在15:45单次保存成功并有草稿卡片只读补核；原skill的draftVerified:false如实保留。带晚间新增必填字段的完整链路尚待专门验收，不重跑旧unknown单或自动补建测试稿。

## 本地持久化与协作记录

Liu于2026-11-23明确：“我可能因为额度问题，会和别的ai共同开发，因此需要把关键信息、进展都持久化到本地盘”；并要求“后续都要这么做”。这是持续执行要求，不仅本轮补一次文档。

唯一当前摘要为本文件。详细每日过程在 `publishing-status-20261123.md` 等按日文档，证据在项目根 `evidence/`；项目根INDEX和两级AGENTS均指向本页。新AI先读磁盘再执行。当前页面只填写/存草稿；上午的v3显式最终发布方案已被v4取代，不将其恢复成待办。旧记录清理已执行并留档，不重建已删除的本地回执。

### 2026-11-23 本次交接整理

- 执行者：Codex，会话 `01a205f3-3296-7510-8105-ad4e4d268422`；范围仅本地交接文档与规则，无业务代码/平台操作/服务重启。
- 已核对：最新磁盘交接、API、发布说明、按日进展、公众号修复证据；运行接口只读快照为v4和0条记录。Git HEAD当时为336b4e4，工作树有多项既有改动，未提交、重置或覆盖这些业务改动。
- 已补：持续更新的时机、必须记录的字段、证据位置、多AI协作边界和读回校验；修正根INDEX对上午过时待办的概括。
- 本次未占用任何业务开发任务；下一位AI按待办选择当次已获授权范围，先登记负责人/文件/状态再动手。不保证所有其他AI已读到本文件。

### 后续每阶段记录格式

在本文件维护当前摘要，详细过程另存证据，至少留下：

```text
日期与执行AI/真实会话：
本阶段目标、已确认需求和授权范围：
正在做/负责人/涉及文件：
已改内容与重要决定（含理由、被替代旧方案）：
验证方式与实际结果（模拟/真实、是否正式加载）：
真实任务ID、错误原文/退出码、证据及备份路径：
剩余事项、阻塞条件、下一步具体动作：
本地入口已读回；其他AI是否已读取：未核实/实际依据。
```

## 工作约定（Liu 2026-11-23 定，后续都这么做）

- 开工先读本文件，再 `Update-Maitian.ps1 -CheckOnly` 核对服务。
- 每次改动后更新本文件的「今天做过的改动」「待办」，发布入口相关再写 `publishing-status-20261123.md`。
- 三组自测通过才重启；重启后把 PID、备份路径、契约写进文档。
- 改动提交 Git；只讲摘要，关键结论必须落盘。

## 必读顺序

1. 本文件 → 2. `repo/docs/publish-api.md` → 3. `repo/docs/ai-publish-prompt.md` → 4. `repo/docs/publishing-status-20261123.md` → 5. `repo/docs/issue-register.md` 顶部。
