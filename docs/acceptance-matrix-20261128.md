# 麦田全功能实测台账

Liu于2026-11-28要求工作台功能逐项实测、留步骤和原始证据。执行人 Codex，会话 `01a205f3-3296-7510-8105-ad4e4d268422`。表格是截至 11 月 29 日的验收状态，未通过和未执行的操作继续挂在原项。

证据根：`../../evidence/full-acceptance-20261128/`；本次采集卡顿专项：`../../evidence/x-collection-stall-20261128/`。

状态：待测 / 执行中 / 通过 / 失败 / 待本人条件。层级分别记录生产真实页面、隔离真实浏览器、离线回归、平台真实操作；离线或模拟发送不得计为真实平台提交成功。每项必须有测试时间、代码版本、步骤、预期、实际和证据路径，不能只写PASS。

### 2026-12-14 14:14–14:15 · 公网只读看板通过

生产入口使用 f71cf72 的独立网关配置。预期为可信 HTTPS、只允许看板登录及读取、原站不中断。证据在 `../../evidence/maitian-readonly-20261213/recheck-1214/`。

- 带与不带 SNI 分别校验证书链和 IP，证书相同。首页 200，三个静态文件与本机部署一致。实际浏览器显示看板访问码输入框和进入按钮。见 no-sni-public.log、with-sni-public.log、web-after.log、assets-compare.log。
- 通过正式 HTTPS 接口登录并逐号读取，对照 18787 的已发作品数与最新采样时间均一致。三个账号均有选题。未登录和退出后为 401，工作台接口及向数据页 POST 为 404。见 https-live.log。
- 比对 gateway-live-before.log 和 gateway-after.log，原四项服务的进程号及启动时间均未变。原 8443 信任校验通过并返回 200。临时管理员断开后只读隧道保持运行。见 atlas-https-after.log、session-closed.log。未在公司网络测试，首次自动续签待观察。

### 2026-12-14 12:08 起 · 只读入口公网 IP

基线 8b79ef9。证据目录 `../../evidence/maitian-readonly-20261213/recheck-1214/`。443 已能建立 TCP 连接，初验 TLS 返回 internal error，未发送访问码。既有 8443 HTTPS 验证通过，回读 200。本机正式只读接口登录、三号数据和登出通过。

独立回环 Caddy 2.11.9 模拟 192.0.2.1 证书与 127.0.0.1 监听地址。未指定默认名称时，不带 SNI 失败，带 IP 名称返回 204。指定默认名称后两种均校验证书通过并取得 204。12 组原有回归与新增网关自测通过。见 standalone-ip-validation.log、final-ip-validation.log、regression-final.log、gateway-test.log。隔离通过与公网放行后的实际验收分开记录。

### 2026-12-13 23:46 起 · Mac 远程只读看板

基线 6a15119，独立新增本地与云端组件，工作台不重启。原始证据目录 `../../evidence/maitian-readonly-20261213/`。

| 校验层 | 核验内容 | 结果 |
| --- | --- | --- |
| 本机正式接口 | 18796 与 18787 依次按槽核对已发布链接、选题数量、最近采样、退出后失效、无私有字段 | 三账号作品和主题数量一致，小红书共用同一批作品。live-final.log |
| 真实页面 | 用相同构建和本机数据、独立临时凭据验证登录、切换、增速、作品、每日趋势、计划、退出 | 四页通过。单日没有跨日基线时显示缺值。临时监听已关闭。详见执行记录.md |
| 隔离回归 | 覆盖 0 与缺值、登录节流、会话时效、写入、未发布作品、URL 参数、不同账号和部分覆盖的跨日数据 | 12 组自测通过，regression-final.log |
| HTTPS 层 | 独立临时证书、本机 Caddy 与转发规则、登录与退出、只读请求 | 通过，tls-test.log。未替换已有系统网关 |
| 真实隧道 | 腾讯云回环经 Mac 专用 SSH 会话核对三号和无权限路径 | 通过，through-cloud.log。不含公网 TLS |
| 同机其他业务 | 核对已运行服务的 PID、运行时间、原 HTTPS 入口及本地工作流 | 原服务未重启，原 HTTPS 入口前后均为 200。host-before.log、host-after.log、atlas-before.log、atlas-after.log、workflow-final.log |
| 公网入口 | 实例内可监听，Mac 与证书机构从公网验证 | 待云控制台条件。初次 443 外部连接超时，尚未通过公信证书与公网登录验收 |

### 2026-12-13 23:25 起 · 三账号选题与独立计划

Mac 本机 18787，基线 fa4c202，功能版本 b4656fd。证据目录 `../../evidence/x-topics-channels-20261213/`。原页面采集通过只读入口，随后在正式版本核对数据、角色、分数和计划。

| 验收项 | 操作与预期 | 实际结果和证据 |
| --- | --- | --- |
| 数据来源 | 分别从两个独立账号搜索日常、影视、演出和奖项，原帖回读核验一个历史作品 | 手动实采 35、71 条独立样本。保留原帖链接、时间、读数。初次宽泛搜索混入技术帖，调整词和分类后复核。more.log、news.json、lifestyle.json |
| 话题与归属 | 核对同一演出各来源后分别手工合题，切换账号，看人数、代表帖阅读与所有者 | 正式页面两处为 6 帖 6 人与 3 帖 3 人。没有相加，不分配、不提交。group.log、执行记录.md |
| 独立计划 | 读回主号及两副号的计划和两种专属入口 | 主号原有列表与搜索、间隔保持一致。两个副号各 4 次采集及 4 次复扫。一个显示 6 条技术候选、另一个显示历史样本与加分。已核可见分组、下次运行和四组具体时段。enroll.log、执行记录.md |
| 时段和互斥 | 用模拟时钟过一整天，验证错开、重启去重、分号暂停、锁、样本筛选及技术候选字段 | 全天 50 个不同分钟。16 次副号模拟请求通过，未对真实网站做模拟提交。11 组自测通过。regression.log、x-topics-channels.log |
| 主号分数 | 使用正式样本在固定时刻分别保留或去除时间、速度，比较四组手算和 rankTopic | 数值一致。labtest.log |
| 部署回归 | 空闲校验、备份、快进、重启、核对数据库和配置、旧工作流指纹 | 27 表与配置一致，5 个工作流、11 个 Gemini 任务未改。deploy.log、workflow-after.log。未改 Windows 或在其真机验收 |

23:43 主号自动复扫通过。23:43:01 观察到取得锁，23:43:16 完成 6 条回读，6 条都有新增采样和有效时速。页面自动显示更新 6 条，有增速从 3 题变成 9 题。两个副号的选题数据不变，锁和专用端口已释放。见 observe.log、after-review.log、workflow-final.log。

副号的正式自动触发仍待下一个工作窗口，仅手动采集与自动调度的隔离回放通过。

### 2026-12-13 23:02–23:17 · 18787 主账号 X 选题自动采样

Codex，b694f78、9280e0d。[本机证据](../../evidence/x-topics-auto-20261213/执行记录.md) · [规则与操作](x-topics.md)。此前手动采样的记录保留供追溯。

| 项目 | 操作和预期 | 结果与范围 |
| --- | --- | --- |
| 时间与重复触发 | 模拟北京整日、换日、启动恢复、重叠回调与暂停 | 标准 17 次采集和 17 次复扫，轻量各 9 次。同一时段只执行一次，未补跑。x-topics-schedule.log |
| 发布优先 | 在临时目录制造锁、队列刚写入、待核实记录、在途评论或端口占用 | 跳过并保留原锁。缺少发布互斥目录时拒绝采样，限流、账号变化或连续失败时暂停。x-read.log、x-topics-schedule.log。未发真实稿测试冲突 |
| 复扫选帖与回写 | 验证保留题、无增速题、搁置、年龄、间隔、原帖下架和编辑冲突 | 隔离时钟回放正式页快照，选出 6 条并回写模拟读数。另测下架跳过、限流停止、采样不覆盖笔记、旧人工编辑被拒。preview.log、regression-preview.log |
| 工作台回归 | 语法与十组离线自测，隔离版试看，正式页在首轮前切换两种频率、暂停、恢复和刷新 | 首轮修复浏览器模块提前加载。回归通过，390 像素宽无整体溢出。正式页面预览随下拉框变化，每小时计划生效。schedule-confirmed.log |
| Mac 部署 | 备份后检查原有 27 表、配置、账号与发布相关文件 | 同一 Mac，PID 46296 → 52612，8787 仍关闭。27 表及配置一致，5 项工作流文件和 11 项 Gemini 计划哈希一致。deploy.log、workflow-after.log。未在 Windows 真机运行 |

首轮定时器实测　23:17 在未点击采集的情况下取得共用锁，23:17:16 读完列表，新增 7 帖、更新 3 帖，页面从 28 帖 24 题自动刷新为 35 帖 31 题。三个 X 端口与锁均已释放。原工作流指纹保持一致。证据 observe.log、first-real.log、workflow-final.log。23:43 属于下一次计划，复扫的自动触发目前为隔离回放通过。

### 2026-12-13 22:16–22:33 · 18787 X 选题中心

Codex，版本 16b9977、f00551c、e58af88。[步骤、回执与部署记录](../../evidence/x-topics-20261213/执行记录.md)。实测限于 Mac 本机，表中时间使用北京时间。

| 范围 | 操作及预期 | 实测与证据 |
| --- | --- | --- |
| X 真实读与去重 | 读取列表和热门搜索，同 ID 更新，近似事件合并 | 16 + 9 项 → 24 帖 23 题。第一次搜索遇到 BUSY 即退出，空闲后完成。feed.json、search.json |
| 18787 页面 | 导入两个短帖和两篇引用长文，应能搜索、展开、对照指标 | 首轮长文只有指标，f00551c 复扫后标题和正文节选可见。人工合成待选一题，搜索选题雷达，展开后有 4 帖 3 人。主账号 28 帖 24 题，17 在榜 7 低信息，其他两个账号 0 题。final.log |
| 真实复扫 | 正式页复扫前 10 帖，以实际间隔验增量，短时间不外推 | 更新 10 条，新增 0 条。两条达到 15 分钟，增量 1959、2621，每小时 7620.7、10181.4，按增速排序与接口一致。另有短间隔增量。final.log |
| 页面回归 | 隔离版改笔记、切换归属、刷新、拆分再合并，390 像素宽确认布局。正式版滚到笔记再搜另一题 | 隔离版读回成功且无整页横向溢出。正式版 e58af88 切换后详情滚动位置从 226.5 回到 0。advance-scroll.log 和本机记录 |
| 部署与隔离 | 部署前备份、部署后逐表比对，检查采集锁、账户、发布和计划文件 | 两次原有 27 表及配置不变，原工作流 5 项哈希相同。deploy.log、article-deploy.log、workflow-after.log。选题、X 只读、认证、平台规则、准备状态、L1 Web 回归通过，见 topics-scroll.log、regression-scroll.log |

未执行真实发帖、Gemini 任务或 Windows 真机操作。未启用后台采集。原台账如下。

2026-11-29 晚新增五项，覆盖账号卡片间距、评论紧凑布局、数据统计首屏、X 作品排序和评论栏目。步骤、实测值、首轮问题与修复后原图见[专项验收](layout-and-columns-20261129.md)。

## 第一阶段（2026-11-28 23:49 的历史快照）

- 原始失败不删除：39组首轮33过/6失败，桌面首轮也有失败，见 `selftests/`、`desktop/` 和 `desktop-isolated/`。旧手工发布表单已改为只读AI接入页，旧分类已删除；测试按现行契约重写，有说明而不是删掉失败断言冒充修好。
- 已修复：后台smooth滚动不动；后台隐藏标签中X仍停止渲染，需使用本轮独立窗口；连续8轮无新内容明确停止；总时限10分钟；按钮不再把采集写成核验；错误摘要直接显示。前台真实18篇采集成功；切到其他独立窗口后真实Peanut18篇、Suki2篇成功，`x-collection-stall-20261128/independent-window-result.json`含逐轮进度、实际时长、原回执。
- 全量39组回归复测通过，日志逐项保存在 `selftests-retest/`。其中3项空白Chrome测试是真实本地窗口操作；其余是离线/隔离层，不冒充真实外部平台。
- 当前18个界面场景桌面1422和窄屏522均逐项通过，每项独立进程/数据库/Chrome，见 `desktop-current/`、`narrow-current/`；旧全套会共用测试数据导致污染，现已改独立运行。发布助手测试先准备实际适配包；固定端口的空白浏览器测试串行，避免测试互抢端口。
- 正式工作台7页×桌面1440/390共14次真实页面检查已完成，无JS错误、无页面横向溢出，完整截图和结果在 `live-ui/`。真实鼠标点击两号检查登录/采集仍在运行，结果完成后更新。
- 新发现并修复：公众号底层prepCommand未显式拒绝publish（上层此前已拒绝），补强边界；只读发布状态页丢失原帖入口，添加仅限published且严格白名单的原帖链接。
- 当前已部署PID25240，备份 `hub-before-20261128-234423-560.db`；本轮尚未全部结束，公开发送/评论、未登录平台与真正午夜触发仍未标通过。

## 2026-11-29 00:06新增真实结果（前一阶段之后）

- 正式界面鼠标实测完成：Peanut与Suki各自“检查登录”及“更新数据”均成功；原图和每条任务startedAt/endedAt/逐轮进度在 `live-ui/results.json`，14次导航原图以及8次动作运行/结束原图均保留。小红书和公众号的实际采集仍失败，原始错误也写入同一JSON，不纳入成功。
- 复制AI指令的实际写入与读回通过；原始字节不同是Windows剪贴板CRLF差异，只归一化换行后全文一致，原字节长度/哈希均保留于 `live-extras/results.json`。两号实际切换与刷新后选择一致也通过。
- 真实本机Codex改稿通过，原稿 `c71490c5-6101-4d1f-8085-f214e7515441`，已建稿→generate→完整结果读回→规则检查→ZIP下载（21520字节）。`manuscript/`存请求步骤、生成记录、ZIP；先前业务忙的409单独保留，未重复建稿。
- **POST-01真实图文草稿曾失败**：上述Peanut原稿准备ID `89e6e6d0-4ee1-4fc4-bb7b-967a13c143e0` 状态unknown，仅1次draft动作，未保存/发布、未重跑。实际X中文按钮为“移除媒体”，旧代码只认英文；另把0%的零宽导航条当忙。已补适配并以原编辑页只读验证完整文字/表情/1图/移除按钮/busy均正确，`strict-readback-fixed.json`为ready:true；**不把只读读回算已经保存草稿**。
- 新增负例 `x-editor-readback-selftest` 验证中文标签/空闲条通过，错字、未载入图片、编辑按钮冒充移除、非零进度、附件上传0%、明确aria-busy均拒绝。原39组之外这组与既有发表回归/三组规定回归通过。
- **独立Suki双图案例也出现unknown**：原稿 `edf1ae4c-a307-4019-a46c-c0b1a07992e5`，准备 `6a52c0ea-871a-47b5-b428-34c03bd4a589`，一次draft动作，原文不同、2张图，不是重跑Peanut原稿。正文和两图严格读回通过，进入save-draft后Runtime.evaluate超时；实际是否保存正在独立只读核对。原错误、阶段/targetId、前后原图在 `suki-multimedia-draft/` 与其准备目录，**未记通过、未重跑或发布**。
- SCH-01首次实际执行尚未确认：00:02:42与00:04:10调度数据库只读结果均last_run_at:null/runs为空，next_run_at继续后移，名义仍00:00。此项未记通过；当前会话持续运行，依赖聊天的形式可能影响调度，已请求Liu选择是否改为独立定时。原始数据 `midnight-dispatch*.json`。没有手工采集冒充定时触发。
- 最新部署PID27888，备份 `hub-before-20261129-000225-424.db`；原unknown锁和实际记录不修改。阶段修复已提交 `12d1a91`，编辑器中文适配待本阶段提交。全功能验收仍未全部完成。

| ID | 功能与主要步骤 | 当前结果 | 验收证据/缺口 |
| --- | --- | --- | --- |
| COL-01 | 正式「账号与采集」点击 Peanut 更新，预期结束并回显；另切到其他窗口验证 | **真实通过，18篇** | [鼠标操作和逐轮回执](../../evidence/full-acceptance-20261128/live-ui/results.json)；[切窗结果](../../evidence/x-collection-stall-20261128/independent-window-result.json) |
| COL-02 | 同上，用 Suki 查看账号和日期 | **真实通过，2篇** | 同 COL-01，回执分别绑定两个账号 |
| COL-03 | 正式页点击小红书采集，预期核准 TwoPeanuts 后写入 | **真实失败，未核实账号** | [原始错误和截图](../../evidence/full-acceptance-20261128/live-ui/results.json)；需本人核对专用窗口，无法仅凭该错误断定会话过期 |
| COL-04 | 正式页点击公众号采集，预期核准公众号后写入 | **真实失败，未核实账号** | 同上，实际报无法确认预期公众号已登录 |
| COL-05 | 切走后台标签，预期能继续或明确失败；刷新后保留真实状态 | **停滞真实复现并显示错误，10分钟总时限有隔离验证** | [原失败](../../evidence/x-collection-stall-20261128/original-failed.json)、[滚动数据](../../evidence/x-collection-stall-20261128/scroll-proof.json)、[隐藏标签复测](../../evidence/x-collection-stall-20261128/hidden-tab-failed.json)、[进度回归](../../evidence/full-acceptance-20261128/selftests-workbench-scheduler/l1-collection-progress-selftest.mjs.log) |
| ACC-01 | 两个X账户点检查、切换后刷新，检查身份和数据归属 | **真实通过** | [登录回执](../../evidence/full-acceptance-20261128/live-ui/results.json)、[切换及刷新](../../evidence/full-acceptance-20261128/live-extras/results.json) |
| ACC-02 | 新增槽、显示原生登录窗口、确认/取消、身份冲突 | **隔离 Chrome 通过；本轮无新账号完成平台认证** | [隔离场景](../../evidence/full-acceptance-20261128/desktop-current/results.json)、[实际空白窗口日志](../../evidence/full-acceptance-20261128/browser-retest-workbench-scheduler/results.json) |
| COLM-01 | 新增栏目、改名、调整窗口、刷新，再验证重复名与无效输入 | **隔离 Chrome / HTTP 通过** | [桌面截图/写入次数](../../evidence/full-acceptance-20261128/desktop-current/results.json)、[窄屏](../../evidence/full-acceptance-20261128/narrow-current/results.json)、[校验](../../evidence/full-acceptance-20261128/selftests-workbench-scheduler/prep-columns-selftest.mjs.log) |
| POST-01 | 建稿→生成→检查→ZIP→两号图文草稿 | **生成与导出真实通过。Peanut 填写读回通过、未保存；Suki 已保存，修复后的核验器重开原稿读回全文和两图。原任务回执保留。** | [生成回执](../../evidence/full-acceptance-20261128/manuscript/results.json)、[Peanut单图](../../evidence/full-acceptance-20261128/manuscript/draft-record.json)、[Suki核验器回执](../../evidence/full-acceptance-20261128/suki-multimedia-draft/production-reader-proof/result.json)、[重开原图](../../evidence/full-acceptance-20261128/suki-multimedia-draft/production-reader-proof/x-draft-after.png) |
| POST-02 | X发帖最终提交、公开作者/全文/配图/时间核验 | **Suki 纯文正式发布通过**。新一轮 Peanut 实发、配图实发和评论另验 | [公开帖](https://x.com/sukicode/status/2126869750328484060)、[原始截图](../../evidence/x-live-publish-20261129/x-publication-verified.png)、[正式回执](../../evidence/x-live-publish-20261129/verified-summary.json) |
| POST-03 | 小红书图文填写/最终提交 | 待本人条件 | 专用账户当前未核实登录，最终提交须具体稿件授权 |
| POST-04 | 公众号图文存草稿与读回 | 待本人条件 | 仅存草稿；专用账户当前未核实登录 |
| COM-01 | 复制AI指令、选账户、核对原帖和评论目标、状态及错误 | **正式复制通过，评论入队在隔离服务通过** | [剪贴板读回](../../evidence/full-acceptance-20261128/live-extras/results.json)、[评论回归](../../evidence/full-acceptance-20261128/selftests-workbench-scheduler/comments-selftest.mjs.log) |
| COM-02 | 真实评论提交及父评论/原帖/正文/作者核验 | 待验收 | 同POST-02，不用历史回执充当新实发；unknown只读核对不重发 |
| DATA-01 | 打开总览和数据统计，预期账户和观测日期正确，缺失显示暂无；分别核对 SQLite 和真实接口 | **真实页面通过，两个 X 账户的汇总和粉丝行读回一致** | [两套真实截图](../../evidence/full-acceptance-20261128/live-ui/results.json)、[接口及 SQLite 对照](../../evidence/full-acceptance-20261128/data-sqlite-and-protected-tables-verified.json)、[聚合回归](../../evidence/full-acceptance-20261128/selftests-workbench-scheduler/l1-summary-selftest.mjs.log) |
| NAV-01 | 打开总览、发布、评论、数据、日历、作品库、账号与采集，检查实际路由/JS/溢出 | **正式 14 次通过，桌面 1440 与手机 390** | [逐页时间和截图](../../evidence/full-acceptance-20261128/live-ui/results.json) |
| API-01 | 鉴权、来源、非法参数、账户隔离、互斥、防重 | **正式忙时 409 已复现；其余在隔离服务覆盖** | [409回执](../../evidence/full-acceptance-20261128/manuscript/busy-409.json)、[各接口测试](../../evidence/full-acceptance-20261128/selftests-workbench-scheduler/results.json) |
| SCH-01 | 麦田后台自动触发、保存结果、重复和重启、系统页读回 | **生产自动补采完成。X两账号18/2篇；小红书和公众号无法核实登录；重启未重复。准点运行待自然跨日。** | [旧任务已暂停](../../evidence/full-acceptance-20261128/legacy-midnight-paused.json)、[最终回执](../../evidence/full-acceptance-20261128/workbench-schedule-finished.json)、[两号篇数](../../evidence/full-acceptance-20261128/workbench-schedule-x-collectors.json)、[重启原回执保留](../../evidence/full-acceptance-20261128/workbench-schedule-after-restart.json)、[桌面原图](../../evidence/full-acceptance-20261128/live-schedule-ui/schedule-final-1440.png)、[手机原图](../../evidence/full-acceptance-20261128/live-schedule-ui/schedule-final-390.png) |
| OPS-01 | 空闲检查→一致性备份→重启→核对进程、页面、契约和保护表 | **真实重启与契约读回通过，7个保护表的全行摘要未变** | [维护回执](../../evidence/publish-redesign-20261123/maintenance-20261129-002654-789.json)、[保护表摘要](../../evidence/full-acceptance-20261128/data-sqlite-and-protected-tables-verified.json) |
| VID-01 | 准备本地视频工程及素材、B站适配包、检查预填 | **本地隔离测试通过；其他平台的实际登录、预填及发出未验收** | [视频工程](../../evidence/full-acceptance-20261128/selftests-workbench-scheduler/video-project-selftest.mjs.log)、[B站预填](../../evidence/full-acceptance-20261128/selftests-workbench-scheduler/video-prefill-workbench-selftest.mjs.log) |

## 复核入口

2026-11-29 晚间增加 [正式工作台逐项实测](button-audit-20261129.md)，含十项缺陷的首次结果、原始截图、修复与正式页面复验。历史平台实测仍见本台账。

2026-11-29 20:38 [平台验收补查](platform-followup-20261129.md)补充两号真实评论证据、Peanut 实发和麦田原回执差别，并记录小红书、公众号采集失败却显示已登录的复现和修复。两国内平台验收仍待实际身份条件。

- 正式界面使用本机 `http://127.0.0.1:8787`。打开相应页面，按表内步骤操作。查看 [生产 UI 结果](../../evidence/full-acceptance-20261128/live-ui/results.json) 中的 `at`、`path`、`width`、`last`、`history` 和 `screenshot`。截图为对应检查时 Chrome 输出的原始 PNG。23:49 前后的采集修复基线为 `12d1a91`，草稿的两次尝试分别使用修复前和选择器修复后的编辑器。后端零点补采使用 00:26:58 的服务部署。
- 隔离页面使用全新临时数据库和 Chrome。对照 [桌面结果](../../evidence/full-acceptance-20261128/desktop-current/results.json) 和 [窄屏结果](../../evidence/full-acceptance-20261128/narrow-current/results.json) 的同名测试记录，每条有截图和断言说明。18 个场景覆盖入口和鉴权、总览、定时状态、统计、发布、栏目、账号、评论。该批运行基于采集修复版本，定时结果行是迁移前方案。真正的 390 宽度见正式页面记录。
- Peanut 的旧编辑器图文读回在同标签通过，保存没有执行。Suki 最初在保存阶段 `Runtime.evaluate` 超时，独立打开 `/home` 一度停留在 X 加载页，指定主框架后仍无正文。00:32 后复核已登录 `@sukicode`，草稿箱里找到唯一全文一致记录，重开看到 180×180 和 512×512 两图均载入。重开时旧正文读取器仍返回不匹配，保留原检测失败及页面原图。结论是平台草稿已保存、麦田误报待确认，底层超时原因仍未查明，原回执未改、没有重试保存。[首次主框架读回](../../evidence/full-acceptance-20261128/suki-multimedia-draft/execution-contexts.json) · [列表全文](../../evidence/full-acceptance-20261128/suki-multimedia-draft/saved-list-retest.json) · [重开检测](../../evidence/full-acceptance-20261128/suki-multimedia-draft/original-draft-proof.json)。
- 夜间批次未新增公开帖或评论。11/29 上午的 Suki 正式发帖见下方 POST-02 补验。评论和其他平台仍按表中条件确认。旧 `unknown` 记录不得重试。

## 麦田后台定时复测（2026-11-29，北京时间）

1. 暂停旧 Codex 任务，核对无旧执行记录、无当日旧日报、无运行锁。经原维护脚本一致性备份并重启，再把本机零点配置切到麦田。没有通过手动采集按钮或 POST 触发当批。
2. 预期服务自行登记昨日的唯一批次，并保留实际时刻。实际名义时间 00:00，开始 00:27:16，结束 00:31:42，状态「部分成功」。Peanut 18 篇、Suki 2 篇。小红书和公众号错误可见。桌面 1440 和手机 390 均截取运行中、完成后的原图，无 JS 报错和页面横向溢出。[原始轮询和截图索引](../../evidence/full-acceptance-20261128/live-schedule-ui/results.json)。
3. 预期同日重启保留原批次。实际再备份重启 `3144 → 27716`，同一条 JSON 回执相同，未启动第二批。[第二次重启回执](../../evidence/publish-redesign-20261123/maintenance-20261129-003232-378.json)。
4. 预期暂停不执行、北京时间边界跨日执行一次、后台重启识别中断。模拟时钟和独立 SQLite 测试通过。首次自然跨日需查看 11 月 30 日 00:00 后页面是否新增 11 月 29 日批次，比较计划/实际开始时间。主机或麦田停机时当日启动补采，观测时间以实际采样为准。[调度回归](../../evidence/full-acceptance-20261128/selftests-workbench-final/l1-schedule-runner-selftest.mjs.log)。
5. 最终自动化回归 41 组通过，包含独立空白 Chrome。此前工作区受限运行 37/41，三个空白 Chrome 用例在正常运行权限通过，另一个 X 编辑器测试夹具已更新，失败日志保留。[首轮](../../evidence/full-acceptance-20261128/selftests-workbench-scheduler/results.json) · [最终结果](../../evidence/full-acceptance-20261128/selftests-workbench-final/results.json)。

## X 草稿核验修复复测（2026-11-29 00:40）

预期原草稿重开时，两个空段边界精确还原、保留表情、两张附件载入。旧读取器误把空段占位的 BR 算成第三个换行，正文比对失败。修复后，按真实 Draft.js 段落边界还原，保留真正的空段及 emoji。保存之后改用独立窗口核验账号与唯一全文，重开核对正文和附件。检查失败保留 `unknown`。不再从页面全文的提示词或任意首行片段推断保存成功。

以同一个 Suki 原草稿使用新核验器成功，`textMatches:true`、`imageCount:2`，有完整原图。原执行的超时回执未覆写。本轮用原保存操作和只读复测覆盖了缺陷，最终构建未另发起一条新保存。长文若在草稿列表被截断或同文多条，保留待确认。[原始多余换行](../../evidence/full-acceptance-20261128/suki-multimedia-draft/draft-block-proof.json) · [修复后核验](../../evidence/full-acceptance-20261128/suki-multimedia-draft/production-reader-proof/result.json) · [7组关联回归](../../evidence/full-acceptance-20261128/draft-reader-regression/results.json)。

00:40 最终代码重启 `27716 → 24416`，契约 v4、首页 200，旧零点回执完全相同。最终全部 41 组自动回归通过。调度提交 `a86d35e`，本段草稿修复对应加入此段的 Git 提交。[部署回执](../../evidence/publish-redesign-20261123/maintenance-20261129-004032-454.json) · [调度读回](../../evidence/full-acceptance-20261128/final-delivery-readback.json) · [最终回归](../../evidence/full-acceptance-20261128/selftests-final-draft-reader/results.json)。

## POST-05　X 编辑页遗留导致早摊未发送（2026-11-29 10:33）

07:01 的原稿 `b7dbda84-c32c-4b9f-83e3-d8595a77ac52`，准备 `27d4058d-9fc7-446c-a7f7-fc71317a3259`。原回执为 `unknown`，浏览器证据停在 `verify-browser`，`submitted:false`，无本次编辑目标及提交意图。复核 Suki 路由与现场唯一编辑页，目标 ID 和 PID 与夜间双图验收原窗口相同。核对该页当前空白、原草稿已保存后，只关闭了这个自建目标，其他标签保留。[原失败与现场证据](../../evidence/x-existing-editor-20261129/original-and-targets.json) · [精确关闭回执](../../evidence/x-existing-editor-20261129/old-target-cleanup.json)。

新逻辑在存草稿或发布已经核实后收尾，确认自建编辑页退出。若发现其他编辑页，则在填写前记录 `X_EDITOR_OCCUPIED`、`failed`、`submitted:false`，不关闭既有页面。不确定是否提交或是否保存的记录继续保留。首次回测原草稿仍有全文和双图，但关闭发出后立即查询仍见核验目标；随后再次查询目标已退出。最终逻辑有界查询实际关闭结果。[第一次读回](../../evidence/x-existing-editor-20261129/post-cleanup-draft-proof.json) · [迟后目标状态](../../evidence/x-existing-editor-20261129/reader-close-delayed.json)。

10:38 最终实测，Suki 原草稿正文及两图齐全，核验前后编辑页均为零。隔离回归覆盖既有编辑页阻断、核实草稿或发布后仅关闭自有窗口、关闭失败不覆写已核实结果、发布未知保留。全量 41 组本地回归通过。备份重启 `21892 → 26672`，首页 200、契约 v4、Suki 可选，早摊原状态和操作历史不变。未新建草稿、未补发早摊，成功发帖后的清理走隔离回归。[现场原图](../../evidence/x-existing-editor-20261129/final-live/x-draft-after.png) · [现场前后目标和草稿回执](../../evidence/x-existing-editor-20261129/final-live/result.json) · [回归](../../evidence/x-existing-editor-20261129/final-selftests/results.json) · [维护回执](../../evidence/publish-redesign-20261123/maintenance-20261129-103847-944.json) · [正式读回](../../evidence/x-existing-editor-20261129/final-readback.json)。

## POST-02 补验　Suki 正式发布（2026-11-29 10:43–10:44）

Liu 明确授权公开发一条实测。使用生产麦田 `5eb59a5`，等待既有评论任务结束后，选 `@sukicode` 与「日常水贴」，建新稿、校验通过，再经 `/api/prep/posts` 调用一次 `fill(mode:publish)`。原稿 `a644d688-4887-4945-8a1d-33ca82d61ffb`，准备 `3ce05226-5f22-4cfc-be27-46a640df20d4`。本轮为纯文字。未沿用未发早摊。

10:43:43 接收 HTTP 202，随后真实点击 X 发布，10:43:58 读到 X 发送提示，10:44:01 在公开帖详情读回作者、全文、时间与实际链接。10:44:02 麦田最终为 `published`，只一次发布操作，`publicVerified:true`、`editorClosed:true`、`existingTabsPreserved:true`。人工查看原始截图也核对到 @sukicode 和完整正文「周日早上，手机先放一边。出门买份热乎的早餐，顺路走一走。」这次验证覆盖公开发帖及成功后关闭编辑页；不计作有图、第二账号或评论实发。

[公开帖](https://x.com/sukicode/status/2126869750328484060) · [原始截图](../../evidence/x-live-publish-20261129/x-publication-verified.png) · [提交意图](../../evidence/x-live-publish-20261129/publish-intent.json) · [原HTTP回执](../../evidence/x-live-publish-20261129/publish-response.json) · [最终记录](../../evidence/x-live-publish-20261129/final-record.json) · [编辑器读回](../../evidence/x-live-publish-20261129/editor-evidence.json)。

## OPS-02　任务结束关闭自己的 Chrome 页面（2026-11-29）

1. **冷启动**。原有 X 共用浏览器入口会开浏览器启动页，后续只关闭另外新建的操作页。第一轮实测发现 Chrome 把命令行的空白页片段替换成新标签页，因此不能据此认领。改为本机临时文件形成唯一标记，只认领精确匹配的页面，复用它进行操作。独立真实 Chrome 复测从一个启动页开始，完成后该页关闭，监听随最后一个窗口退出。[第一轮](../../evidence/browser-window-cleanup-20261129/real-isolated-chrome.json) · [最终实测](../../evidence/browser-window-cleanup-20261129/real-isolated-chrome-final.json)。
2. **已有浏览器**。独立真实 Chrome 保留一个模拟用户页，复用操作仅增加一个临时页，结束后页面 ID 恢复到原集合。X 登录检查和发布前的当前账号核对使用临时标签。采集仍保留独立窗口，避免切走主窗口后滚动停滞。评论执行与独立读回统一关闭各自页面，连接或操作失败走同一收尾。手动登录、留给本人处理和结果未知的编辑页继续保留。
3. **正式账号检查**。维护脚本备份并重启 `26672 → 25784`，契约 v4、首页 200。首次测试程序假定 Peanut 已在监听，未触发操作就退出。修正观测脚本后，Peanut 和 Suki 各通过一次账号检查，两号操作前后均无残留 Chrome 窗口。评论发送与公开发帖本轮未重新执行，收尾路径由隔离回归覆盖。[首次观测](../../evidence/browser-window-cleanup-20261129/production-initial-no-listener.json) · [正式检查前后](../../evidence/browser-window-cleanup-20261129/production-checks.json) · [41 项本地回归](../../evidence/browser-window-cleanup-20261129/final-selftests/results.json) · [维护回执](../../evidence/publish-redesign-20261123/maintenance-20261129-105804-995.json)。
4. **正式采集**。10:59 启动一次 Suki「更新今日作品数据」。采集中实测一个窗口，11:01 正常完成并读回当日 8 篇，完成后窗口与监听均归零。既有草稿和公开记录无新提交。[正式采集前后窗口和回执](../../evidence/browser-window-cleanup-20261129/production-collection.json)。

## POST-06 / COM-03　Suki 三场定时与评论前置核验（2026-11-29 19:45–19:53）

- 早摊只在浏览器预检失败，无提交；详见 POST-05。午摊原稿 `a6cd07e5-e4f2-4a32-87d8-e732ec7af74f` 关联 11/28 的准备记录 `db87cc5b-f531-40b8-bb7c-b070a9ac38ed`，11/29 回执误报已发，本日没有新提交。晚摊在对照昨日正文后停止，没有本次麦田稿件；依据 Suki 项目交接与正式数据库，不能定义为 X 当次拒发。[生产原始追查](../../evidence/suki-stall-incident-20261129/production-before.json) · [旧读回](../../evidence/suki-stall-incident-20261129/real-before-view.json)。
- Suki 的三时段第一行取本轮北京时间日期，其他段落、标签、运行键防重保留。9 个离线预览覆盖三时段、跨月、无效日期拒绝。已经按备份哈希写回 Suki 原脚本和交接；本轮不触发定时。日常内容仍应避免实质重复。[预览结果](../../evidence/suki-stall-incident-20261129/template-previews.json) · [写回证明](../../evidence/suki-stall-incident-20261129/suki-installed.json)。
- 对新 X 稿件查重时返回 `409 DUPLICATE_CONTENT`，不把既有准备编号绑定给新稿。历史误关联在稿件与状态页显示失败和未提交；底层旧准备记录及公开链接保留，误关联稿不能继续提交。正式重启后原午摊今天为 `failed`、`submitted:false`，昨天仍为 `published` 且原操作次数 1，早摊原 `unknown` 保留。[正式读回](../../evidence/suki-stall-incident-20261129/real-after-view.json) · [部署回执](../../evidence/publish-redesign-20261123/maintenance-20261129-195250-033.json)。
- 生产中 8 个回复框失败均有目标快照且 `mayHaveSent:false`，旧回执不分缺编辑框与预览不符等原因。新判据允许共用外层回复对话框里唯一且严格匹配的预览，记录缺框、预览不符、出现已有文案等具体原因。真实隔离 Chrome 通过了外层预览配内层空编辑框、错目标/账号/预览拒绝。此为已证实的页面结构缺陷和测试覆盖，尚无证据说明 8 个外部页面当时都采用此结构。无新发、无补评与候选扩量。[浏览器原图及结果](../../evidence/suki-stall-incident-20261129/browser-comments/results.json) · [41 项本地回归](../../evidence/suki-stall-incident-20261129/final-selftests/results.json)。

## 2026-12-13 Mac 专用工作台数据接入

代码 `74c0d80`，北京时间 10:09–10:17。验收由 Codex 在 18787 和隔离副本上执行。[本机证据](../../evidence/mac-dashboard-20261213/执行记录.md)位于项目外层，业务数据库和配置不进 Git。

| 操作 | 预期 | 实际 |
| --- | --- | --- |
| 在隔离数据库重复导入发布回执，模拟审核变化和缺值 | 作品去重、未通过排除、零值保留 | 通过，verified/results.log 全部 15 组通过 |
| 从部署前副本启动服务，分别模拟 win32、切换端口、关闭开关 | 均不导入、启用调度或覆盖原账号 | 通过，scope-simwin.log、scope-alternate.log、scope-off.log。未在 Windows 真机实测 |
| 正式主账号打开作品库、日历、统计和首篇笔记详情 | 同一作品只计一次，日期、指标和平台对应 | 通过，初始 185 篇，12 月 13 日 08:00 的笔记浏览为零，4 篇未通过单列 |
| 正式页面切换 3 个 X 账号并恢复主账号 | 作品、评论及粉丝按账号隔离 | 通过，评论数与后台一致，已采集到的流量可见。见 verify-second.log |
| 10:12–10:18 正式启用后台调度并回读 | 已绑定账号逐个采集，复用专用小红书流程，原记录保留 | 本轮补采成功，三组 X 和小红书均有实测数据，平台实际 13 篇 X 中 12 篇有浏览量，主账号和小红书合计显示 74 篇有浏览数据。见 final-read.log、final-check.log。实际零点自然触发尚未到时 |

## 2026-12-13 12:04 X 编辑器等待和草稿恢复

版本 `8e213eb`，执行人 Codex。[本机记录](../../evidence/x-draft-recovery-20261213/执行记录.md)保留首次失败、修正和验证日志。

| 范围 | 操作与预期 | 实际 |
| --- | --- | --- |
| 离线模拟 | 延迟到 25 秒出现账号通过，30 秒仍缺失停止 | 通过，校验 250 毫秒间隔和是否写入正文，见 final/results.log |
| 隔离 HTTP | 同账号同稿首次草稿失败允许一次恢复，发布模式、错误时间、重复执行被拒 | 通过，实际路由和临时数据库，模拟编辑器。见 replay-final.log |
| 正式 18787 | 不存在的稿件可走 draft 恢复入参校验，原稿和库保持不变 | 通过，draft 进入查找返回 404、execute 400，原操作仍仅一次。没有平台实际草稿操作。见 deploy.log 与 live-check.log |
