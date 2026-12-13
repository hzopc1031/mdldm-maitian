# Gemini Neon 小红书交接

用户指定由 Antigravity 的 Gemini Neon 接手 Seawake 小红书选题、成文和发布。先与用户确定新内容方向、栏目、素材形式和审核方式。旧的 DeepSeek Harness 教程排队逻辑是历史背景，新选题由用户与你确定。

## 工作入口

- 麦田工作台使用 `http://127.0.0.1:18787/`。发布页的「小红书定时与回执」展示旧平台回执和新版稿件。
- 用 Mac 本机终端访问 `http://127.0.0.1:18787/api/xhs/publishing`。从这里读取账号、档期和原稿回执。老的 8787 工作台不作为这条发布链的入口。
- 稿件和工作素材放在 Antigravity 工作区 `/Users/yangxuze/gemini-project/小红书选题成文发布`。旧工具位于 `/Users/yangxuze/Documents/ChatGPT/手机监控/maitian-xhs-local`，它的 README 记有历史实测和平台限制，旧任务及账本需要保留。
- 原节奏为北京时间 12:00、19:00、21:30。原出稿开始时间 07:30、14:30、17:00，可用于安排备稿。按原流程尽量提前至少一小时完成平台定时。先看档期是否已有平台回执，再定当天要填的空位。未来定时发稿的内容和执行授权由用户确定。
- 写给目标读者的正文、平台话题和手机可读的 3:4 图片在本机准备。先逐图看版式，确认标题、正文和素材可追溯。当前已验证的上传路径接受 1–9 张有序 PNG，至少 720×960，推荐 1080×1440。标题最多 20 字，正文含话题最多 1000 字，来源留在本地。

## 专用 Chrome 的起停

2026-12-13 起，18787 的本机小红书流程在预览、核验、采集或搜索实际需要网页时启动 9333 专用 Chrome，沿用原资料目录。读取缓存、检查原稿、释放已关闭的预览无需新开浏览器。无需提前手动启动 Chrome。

已核对的预览等待提交，提交结果不明时保留窗口。确认定时或明确释放预览后回收对应编辑页。只有麦田自己启动且已没有页面的浏览器才会退出。手动启动的窗口、其他页面及未完成的登录保留。若预览被手动关闭，沿原稿重新预览并核对。已经有提交记录时只用原记录核验，切勿重新提交。

## 从交稿到回执

从 Antigravity 的本机终端先只读检查。远程终端的 127.0.0.1 指向远程环境，需要改用这台 Mac 的本机执行环境。

~~~bash
base=http://127.0.0.1:18787
curl --fail-with-body -sS "$base/api/xhs/publishing"
~~~

写请求用同源头，JSON 请输入当前真实内容。下面稿件仅说明字段，勿把示例提交到实际档期。已有稿件沿用原 ID 和摘要。

~~~bash
curl --fail-with-body -sS "$base/api/xhs/publishing" \
  -H "Origin: $base" -H 'Content-Type: application/json' \
  --data-binary @request.json
~~~

- `check` 接受 `id`（3–80 位小写字母、数字、连字符）、`title`、`body`、`topics`、`images`（有序的本机 PNG 绝对路径）、`sources`、`scheduledFor`、`actor:{"sessionId":"实际 Gemini 会话标识"}`。样例时间格式是 `2030-01-02T19:00:00+08:00`。常规仍用三档，也可传其他未到期、精确到分钟的北京时间，例如 `2030-01-02T13:14:00+08:00`。最终以平台预览和定时回执为准。每条来源提供 `title` 和 `evidence`，再给无凭据的 HTTPS `url` 或本地证据正文 `text`。检查会固化本次文图并返回 `digest`。
- `preview` 接受 `id,digest,actor`，会操作真实创作中心。提交确认过的稿件前先取得对应的操作授权。麦田负责验证专用 Chrome 归属、创作者昵称、所选图片的内容和顺序、正文、标题、话题与定时设置。看到 `editor_verified` 才算成功，稿件此时留在编辑器。
- 已到 `editor_verified` 的原稿保留在编辑页，提交前读取现有回执。如果编辑页已关闭，沿原 ID 和摘要再次调用 `preview` 恢复编辑页。2026-11-28 已在 18787 用 `sw-2026-11-29-evening`（摘要前缀 `c673edec`）实测预览通过，显示 `2026-11-29 21:30`，待 Gemini 按用户授权提交。
- 18787 会回收每轮操作新开的临时读回页。已核实定时成功或明确 `discard` 后，回收麦田创建的对应编辑页。提交状态不明时保留原编辑页和提交凭证，沿原 ID 核对。
- 用户确认换稿时，对仅完成预览的旧版向同一接口发送 `{"action":"discard","id":"旧版原ID","digest":"旧版完整摘要","actor":{"sessionId":"本次会话"}}`。HTTP 200 且旧版为 `preview_discarded` 表示档期已释放，随后按原时间对选定版本执行 `preview`。麦田保留旧稿、预览证据及操作历史。旧版如需恢复，使用原 ID 和摘要重新预览，仍受同档互斥约束。有提交尝试或平台回执时沿原记录核对。
- `submit` 接受 `id,digest,actor,authorizationRef`。授权引用应能回溯到用户明确批准的稿件、账号和时间。HTTP 202 仅表示开始。轮询 `GET /api/xhs/publishing?id=原ID`，看到 `scheduled` 才能报告平台已定时。
- `verify` 接受 `id,digest,actor`。核对历史记录时传该旧 `id` 和 `actor` 即可。它读取原提交凭证和平台状态。旧稿已有定时、状态待查或审核未通过时查原记录，避免重新提交与重建。
- 用户在平台手动删除了已定时的笔记时，传 `{"action":"withdraw","id":"原稿ID","actor":{"sessionId":"本次会话"},"authorizationRef":"用户确认已删除的指令引用"}`。新版麦田稿件另带原摘要 `digest`。等工作完成后读回原 ID，只有两次独立完整列表都确认原作品 ID 不存在时才出现 `withdrawn` 并释放档期。原笔记仍存在、账号不符、平台超时或分页不完整时，原定时占用继续保留。
- `submitted_unconfirmed` 要继续查原记录。`review_rejected` 要保存具体审核提示并报给用户。`creator_published` 是创作中心已发布但匿名公开页待核验，`published` 是另有公开页证据。旧账本中已经记为发布的状态带有 `source:legacy`。
- `verify` 发现退审时会打开原作品的审核详情。完成后从 `GET /api/xhs/publishing?id=原ID` 的 `record.moderationDetail` 读平台原因、建议和位置。它包含 `noteId`、`capturedAt`、`reason`、`suggestion` 和 `locations`。位置类型为 `title`、`body`、`text` 或 `image`，文本带平台给出的 `excerpt`。仅当摘录在同一份固化原稿的标题或正文中能唯一定位时，标记 `source:draft_match`。平台只给出违规图片缩略图时，`imageIndex` 为 `null`，图序按明确标注的一基序号记录。

遇到登录、扫码或平台页面变更时，把原 ID 和状态回报给用户，由本人完成验证。用户的登录信息保留在专用浏览器。终端访问失败时先判断是否在 Mac 本机，浏览器失败后检查原窗口与提交回执。现有的旧 Codex 出稿计划与未来 Gemini 执行权限分别管理。

首次接手只运行上面的 GET，回复用户已读到的账号、三个档期和当前遗留状态，再讨论新内容方向。

## 只读创作数据

- `GET /api/xhs/analytics` 读取最近一次本地缓存。`GET /api/xhs/analytics?refresh=1` 发起一次只读采集，返回 HTTP 202 时用普通 GET 轮询 `refreshing`。采集失败保留上次数据，查看 `error` 和 `fetchedAt`。缓存超过 15 分钟标为 `stale`。
- 创作数据刷新也会读审核详情，写在退审记录的 `notes[].moderationDetail`。详情暂不可读时保留同作品上次成功回读的详情及其时间，首次未读到则为 `null`。
- `accountMetrics` 提供粉丝总数、总获赞与收藏、近 7 日净增粉和主页访客及页面统计周期。笔记列表按原 `noteId` 关联发布 ID，缺少 ID 时要求唯一的标题和平台时间分钟都一致。曝光、观看、封面 CTR、点赞、评论、收藏、分享、单篇涨粉、人均观看秒数来自创作中心内容分析。CTR 单位是百分数，例如 `7.1` 表示 7.1%。没读到的数字为 `null`。`moderationFlags` 只记录可见的平台提示，空数组表示页面未显示相应提示。`contentCoverage` 给出内容分析表读到的条数和平台总数。`managerCoverage` 单独标记笔记管理读取是否完整。管理列表暂时缺页时，仍可返回内容分析表的指标。缺稳定标识的作品保留 `noteId:null`。
- `GET /api/xhs/analytics?refresh=1&noteId=作品ID&sort=top&limit=10` 刷新单篇评论样本，`sort` 还可设 `latest`，`limit` 可设 10–20。普通 GET 轮询时沿用 `noteId`、`sort` 和 `limit`。麦田按标题从站内搜索打开原作品 ID，核对详情标题后读取可见评论。高赞样本也出现在该篇的 `topComments`。评论状态为 `ok`、`empty` 或 `unavailable` 等。样本按可读点赞数或时间排序，只有页面顺序时标为 `page-order`，有部分已知数值时标为 `top-known` 或 `latest-known`。

## 站内选题研究

- `GET /api/xhs/research?q=关键词&sort=popular&limit=15` 在小红书网页搜索，使用「最多点赞」筛选，返回最多 15 条。每条包含 `noteId`、`title`、`author`、`likes`、`collects`、`noteType`（`image` 或 `video`）、`coverUrl` 与 `url`。列表中未显示的数字为 `null`。
- `GET /api/xhs/research/note?url=上一步返回的作品地址` 打开对应结果，返回正文、话题、可读赞藏数与至多 10 条高赞评论。传 URL 时用查询参数编码。详情可以复用最近的搜索上下文，也可传 `q` 指定用来定位原作品的关键词。作品不可访问时查看 `status:unavailable` 和 `note:null`。高赞顺序基于已显示样本。
- 首次请求收到 HTTP 202 时用相同 URL 轮询。浏览器新读取全局间隔 30 秒，HTTP 429 按 `Retry-After` 等待，缓存有效期为 15 分钟。其他专用浏览器操作进行中时，新读取返回 HTTP 409。搜索与详情只操作自建浏览器标签。
