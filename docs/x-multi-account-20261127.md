# X通用多账户改造

2026-11-27，Codex，本会话。用户先要求X支持双账户，随后明确：账户不能定死，由用户自行登录。本轮采用通用多账户，非Peanut/Suki硬编码。

## 方案与执行边界

- 保留原默认X账户及旧记录兼容；页面可新增独立账户槽，名称仅作备注，不作为登录身份。
- 每槽稳定ID、独立专用profile/端口；首次在官方/home自行登录，以可见当前账号菜单绑定实际handle，禁止凭填写昵称或公开资料页绑定。之后身份变化失败，不静默换号。
- 登录/采集状态、粉丝及作品统计、发布准备/回执均携带账户ID；新账户未登录不假填数据。任意新用户账号均可绑定，不限制Peanut/Suki。
- 不复制普通Chrome凭据，不修改公共x-publish账号路由，不启动或接管其他项目的浏览器。UI操作未来使用该槽自己的专用窗口，测试用隔离数据库和假浏览器。
- API/前端/CLI及防重锁一并处理；旧调用缺账户ID仍默认原账户，不自动把旧稿切到新账户。
- 不恢复零点调度或补采，不因改造发表/存草稿任何测试内容。

## 进展

已核对：现有状态/动作键按platform唯一，粉丝followers主键(day,platform)，发布器端口9336硬编码，原稿/准备记录未有账户维度；需避免只加选择器却串数据。

2026-11-27 19:35：账户注册、首次身份绑定、登录/采集CLI、状态键、粉丝账本、统计筛选、原稿及旧交稿accountId、防重摘要及回执归属、每日脚本逐账号循环均已实现。原稿创建顶层accountId，旧交稿input.accountId；缺省/default兼容原账户。来源runId防重包含账户；同原帖ID仍全局防重。已绑定槽不可静默更换handle，未绑定槽不能采集/收稿。浏览器执行显式false保留，不被新账户覆盖。

新增账户profile为repo/chrome-profile-l1-x-<24位随机ID>，端口从9410–9499分配；API不接受profile/port/handle。原账户9341采集与既有9336编辑器兼容，新账户编辑器仅用本次新启且归属核验的同槽浏览器，存草稿/明确发布后关闭；不会接入其他项目现有Peanut/Suki浏览器。新增账户不支持仅填不存的execute，避免关闭后丢稿。X真实保存/发布未验收；本轮没有平台动作，不能据模拟回执声称真实发帖成功。

13项回归退出0：platform-rules、prep-status、l1-web、x-multi-account、l1-x、l1-daily、l1-account、l1-summary、l1-login、l1-browser-control、l1-browser-close、l1-prep-intake、publish-prep。publish-prep旧模拟测试原先用真实随机延时却只等一个event-loop，已注入空等待，仅测试替身使用；已发布记录重入按既有幂等返回核验，不要求抛错。旧登录仍不加载SQLite，新增槽绑定才按需加载。

真实隔离Chrome：连续新增两槽、未绑定采集禁用、真实切换刷新/持久化及旧数据隔离均通过，桌面innerWidth1422/窄屏522，不冒称390。证据在项目根evidence/x-multi-account-20261127/desktop及narrow，原始PNG未裁剪/重绘。默认sandbox下隔离Chrome退出2147483651，无具体根因证据；同一入口经正常require_escalated审核后退出0。空白浏览器显示/取消和关闭检测也在正常审核下通过，未连接平台或现有浏览器。

历史19:35阶段：当时正式更新尚待维护；现已完成，见下文与执行记录。起始README-L1-windows.md和handoff的19:06服务恢复补记属于外部已有修改，保留，不纳入本次提交。原零点任务尚未恢复；本轮只适配脚本，不重建调度。

## 使用与接口

### Liu后续要求：发布时必选已登录账户

基础多账户已于19:36上线，12408→5320；9张业务表的行数及内容摘要完全一致，8个HTTP入口200，正式未增加任何测试账户。用户随后追加要求已实现并于19:48维护上线（5320→8772）：每份可执行原稿显示X发布账户下拉框，仅来自已确认登录名单，不预选；选择后检查、冻结目标，再存草稿/发布。无账户/未登录/目标不符由前后端双重拒绝。原稿尚无X准备记录可显式select-x-account，已有准备或未知结果不换号、不重建。最终fill必须accountId；兼容缺省仅保留给创建/旧交稿，不适用于实际X存草稿/发布。

后续隔离UI验收：两已登录身份加一未登录槽，只有两已登录项可选；空选择被阻止；选择→真实本机检查→模拟最终执行→刷新回执通过，桌面1422/窄屏522。最终平台动作强制mock，未发布或存平台草稿。证据publish-desktop/publish-narrow/results.json。评论模块仅答疑：可接现有浏览器自动化执行，工作台增加账号选择、队列、防重和回执；未开发、未发送评论。

1. 工作台「账号与采集」→「新增X账户」，只填便于区分的备注。
2. 在该账户卡点击登录，在其独立窗口自行登录X。只从官方/home当前账号菜单绑定身份，成功后卡片显示实际@handle。
3. 每卡分别更新数据；顶部选择器仅切换查看范围，不会修改已有稿件目标。未采集数据不造数。
4. GET /api/prep/contract 的xAccounts提供id/label/handle，AI按本篇实际目标选择accountId。POST /api/prep/posts的create顶层传accountId；旧POST /api/prep的create传input.accountId。省略为default，已有记录不能换号。X公开回执须与该槽handle一致。
5. POST /api/l1/x-accounts {label}新增，GET /api/l1/status?accountId=ID查看；POST /api/action附accountId；overview和prep/status用?xAccount=ID筛选。命令行l1-run/l1-inspect附--account-id ID。暂不提供账户删除/改名。

## 当前完成状态

2026-11-27 19:49，两阶段均上线，最终PID8772。两份备份、13项回归、桌面/窄屏两组验收、业务数据摘要一致与接口源码读回见[执行记录](../../evidence/x-multi-account-20261127/执行记录.md)。第二个真实账号待用户自行登录；没有平台/评论动作，零点调度未恢复。

## 23:06 显示窗口修复与登录诊断

show-l1-browser.ps1旧ValidateSet不支持9410，现按范围9410–9499及动态profile格式兼容，原PID/二进制/profile/端口归属不变。PS5解析、真实9499空白窗口、三守卫、四回归通过；正式9410显示请求window_shown，helper即时加载，无服务重启。X继续另已确认校验提示“抱歉，目前不允许你登录。”，X页面未显示，具体拒绝依据未知；不视为已登录、不改绑定或复制凭据。证据../../evidence/x-second-login-20261127/原因结论.md和../../evidence/show-account-window-20261127/执行记录.md。
