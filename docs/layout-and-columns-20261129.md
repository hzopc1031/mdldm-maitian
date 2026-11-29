# 麦田页面与 X 评论栏目验收

2026-11-29 21:50–22:05（北京时间），Codex。范围来自项目根 [后续要做的以及当前的问题.md](../../后续要做的以及当前的问题.md)，共五项。基线提交 `6d52988`。下列正式测试使用本机 8787、真实库和独立空白 Chrome，只允许回环 GET。提交和编辑评论的测试使用隔离 SQLite 与实际 HTTP 处理器。

| 测试 | 步骤与预期 | 实际结果 | 原始证据 |
| --- | --- | --- | --- |
| 账号卡片 | 打开账号与采集，在 1440、1204、880、390 px 核对 X 表单、两个账号和下方平台卡片的边界 | 旧页面四种宽度上下间距都是 0 px。修复后上下及账号之间均为 16 px，横向溢出 0 px | [修复前数据](../../evidence/layout-and-columns-20261129/before/results.json)、[1204 px 截图](../../evidence/layout-and-columns-20261129/after/1204-cards.png)、[390 px 截图](../../evidence/layout-and-columns-20261129/after/390-cards.png) |
| 评论列表 | 打开正式评论页，量首条高度、展开详情。隔离浏览器用双行正文验证换行和已发送链接 | 1440 px 从 368 降至 100 px，390 px 从 430 降至 143 px。正文保持换行，详情可展开查看原帖、回复对象、来源和回执 | [桌面](../../evidence/layout-and-columns-20261129/after/1440-comments.png)、[手机](../../evidence/layout-and-columns-20261129/after/390-comments.png)、[隔离结果](../../evidence/layout-and-columns-20261129/isolated-narrow/results.json) |
| 数据统计 | 开 1440 和 390 px 的数据统计页，核对历史指标、作品排行与今日统计的顺序 | 历史累计数据先显示，X 排行在今日汇总上方。今日缺失和部分采集状态沿用原始数据。修复前屏幕首先呈现今日摘要，易让已有历史数据被忽略 | [修复前](../../evidence/layout-and-columns-20261129/before/390-traffic.png)、[修复后](../../evidence/layout-and-columns-20261129/after/390-traffic.png) |
| X 按浏览量和点赞排序 | 鼠标点两种排序，逐行对照两账号 /api/overview 中的实际作品 ID 和指标。Peanut 翻到第二页再返回，点标题打开作品详情 | Peanut 269 篇，浏览量和点赞数分别有 269 和 233 篇，首位 2796 浏览、115 点赞。Suki 11 篇，分别有 11 和 7 篇，首位 895 浏览、37 点赞。未采到的值排在已知值之后，显示「暂无」 | [正式结果](../../evidence/layout-and-columns-20261129/after/results.json)、[第二页](../../evidence/layout-and-columns-20261129/after/1440-traffic-page-2.png)、[Suki 点赞](../../evidence/layout-and-columns-20261129/after/390-suki-traffic-likes.png) |
| 评论栏目 | 正式页切换「未填写栏目」和已有栏目，核对实时 AI 指令。隔离服务测试新任务漏填或错填校验、旧记录补填、组合筛选、刷新保持和旧请求防重 | 新评论必填 `input.column`，从帖子共用栏目选择。旧评论保留「未填写栏目」，可在详情补填。隔离测试编辑原 unknown 记录后读回同 ID、同状态，执行与防重信息保持 | [正式筛选](../../evidence/layout-and-columns-20261129/after/390-comment-filter.png)、[API 测试](../../evidence/layout-and-columns-20261129/selftests/comments.log)、[桌面隔离结果](../../evidence/layout-and-columns-20261129/isolated-suite/results.json) |

首次正式复测的 390 px 排行，长标题把指标列挤进了横向滚动区，保留[首轮截图](../../evidence/layout-and-columns-20261129/after-first-pass/390-traffic-likes.png)。调整表格列宽和标题换行后，1440 与 390 px 的排行横向溢出均为 0，两列指标同屏可读。最终 [390 px 点赞截图](../../evidence/layout-and-columns-20261129/after/390-traffic-likes.png)。

## 部署与复核

- 22:01 维护窗口空闲，SQLite 备份 `hub-before-20261129-220125-195.db`，进程 `5916 → 24416`，正式首页 200，发布契约 v4，评论契约 v2。最终表格列宽由服务直接读取的新 CSS 提供。 [维护回执](../../evidence/publish-redesign-20261123/maintenance-20261129-220125-195.json)
- 四组节点回归通过，桌面 18 个隔离 Chrome 场景通过，540 px 请求宽度下四项重点场景通过。正式 GET-only 审计保留 8 个修复前及 17 个修复后截图和数据。窗口验证完成后关闭，本次测试端口 19587 已退出。 [回归日志](../../evidence/layout-and-columns-20261129/selftests/)、[隔离总结果](../../evidence/layout-and-columns-20261129/isolated-suite/results.json)、[正式总结果](../../evidence/layout-and-columns-20261129/after/results.json)
- 实库 212 条评论和 212 条请求连同栏目、发布、准备、账号六张表，与备份逐行摘要一致。本次验收没有平台提交。 [摘要](../../evidence/layout-and-columns-20261129/protected-tables.json)
- 调用方若缓存旧版评论请求，需要重新读取 [评论 API](comments-api.md) 或页面「复制 AI 评论接入指令」，把 `input.column` 加入新任务。旧请求按原 ID 查看，历史未填栏目由用户按实际内容补录。
