# Gemini Neon 小红书交接

用户指定由 Antigravity 的 Gemini Neon 接手 Seawake 小红书选题、成文和发布。先与用户确定新内容方向、栏目、素材形式和审核方式。旧的 DeepSeek Harness 教程排队逻辑是历史背景，新选题由用户与你确定。

## 工作入口

- 麦田工作台使用 `http://127.0.0.1:18787/`。发布页的「小红书定时与回执」展示旧平台回执和新版稿件。
- 用 Mac 本机终端访问 `http://127.0.0.1:18787/api/xhs/publishing`。从这里读取账号、档期和原稿回执。老的 8787 工作台不作为这条发布链的入口。
- 稿件和工作素材放在 Antigravity 工作区 `/Users/yangxuze/gemini-project/小红书选题成文发布`。旧工具位于 `/Users/yangxuze/Documents/ChatGPT/手机监控/maitian-xhs-local`，它的 README 记有历史实测和平台限制，旧任务及账本需要保留。
- 原节奏为北京时间 12:00、19:00、21:30。原出稿开始时间 07:30、14:30、17:00，可用于安排备稿。按原流程尽量提前至少一小时完成平台定时。先看档期是否已有平台回执，再定当天要填的空位。未来定时发稿的内容和执行授权由用户确定。
- 写给目标读者的正文、平台话题和手机可读的 3:4 图片在本机准备。先逐图看版式，确认标题、正文和素材可追溯。当前已验证的上传路径接受 1–9 张有序 PNG，至少 720×960，推荐 1080×1440。标题最多 20 字，正文含话题最多 1000 字，来源留在本地。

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
- `submit` 接受 `id,digest,actor,authorizationRef`。授权引用应能回溯到用户明确批准的稿件、账号和时间。HTTP 202 仅表示开始。轮询 `GET /api/xhs/publishing?id=原ID`，看到 `scheduled` 才能报告平台已定时。
- `verify` 接受 `id,digest,actor`。核对历史记录时传该旧 `id` 和 `actor` 即可。它读取原提交凭证和平台状态。旧稿已有定时、状态待查或审核未通过时查原记录，避免重新提交与重建。
- 用户在平台手动删除了已定时的笔记时，传 `{"action":"withdraw","id":"原稿ID","actor":{"sessionId":"本次会话"},"authorizationRef":"用户确认已删除的指令引用"}`。新版麦田稿件另带原摘要 `digest`。等工作完成后读回原 ID，只有两次独立完整列表都确认原作品 ID 不存在时才出现 `withdrawn` 并释放档期。原笔记仍存在、账号不符、平台超时或分页不完整时，原定时占用继续保留。
- `submitted_unconfirmed` 要继续查原记录。`review_rejected` 要保存具体审核提示并报给用户。`creator_published` 是创作中心已发布但匿名公开页待核验，`published` 是另有公开页证据。旧账本中已经记为发布的状态带有 `source:legacy`。

遇到登录、扫码或平台页面变更时，把原 ID 和状态回报给用户，由本人完成验证。用户的登录信息保留在专用浏览器。终端访问失败时先判断是否在 Mac 本机，浏览器失败后检查原窗口与提交回执。现有的旧 Codex 出稿计划与未来 Gemini 执行权限分别管理。

首次接手只运行上面的 GET，回复用户已读到的账号、三个档期和当前遗留状态，再讨论新内容方向。

## 只读创作数据

- `GET /api/xhs/analytics` 读取最近一次本地缓存。`GET /api/xhs/analytics?refresh=1` 发起一次只读采集，返回 HTTP 202 时用普通 GET 轮询 `refreshing`。采集失败保留上次数据，查看 `error` 和 `fetchedAt`。缓存超过 15 分钟标为 `stale`。
- `accountMetrics` 提供粉丝总数、总获赞与收藏、近 7 日净增粉和主页访客及页面统计周期。笔记列表按原 `noteId` 关联发布 ID，缺少 ID 时要求唯一的标题和平台时间分钟都一致。曝光、观看、封面 CTR、点赞、评论、收藏、分享、单篇涨粉、人均观看秒数来自创作中心内容分析。CTR 单位是百分数，例如 `7.1` 表示 7.1%。没读到的数字为 `null`。`moderationFlags` 只记录可见的平台提示，空数组表示页面未显示相应提示。`contentCoverage` 给出内容分析表读到的条数和平台总数。`managerCoverage` 单独标记笔记管理读取是否完整。管理列表暂时缺页时，仍可返回内容分析表的指标。缺稳定标识的作品保留 `noteId:null`。
- `GET /api/xhs/analytics?refresh=1&noteId=作品ID&sort=latest&limit=10` 刷新单篇评论样本，`sort` 可设 `top`，`limit` 可设 10–20。创作中心当前显示评论总数。评论正文采样尝试读取同一作品可见公开页，网页不可访问或控件不匹配时返回 `unavailable`，与创作中心明确为 0 的 `empty` 分开。可用时按已读取的样本排序，排序字段缺失时标为 `page-order`。
