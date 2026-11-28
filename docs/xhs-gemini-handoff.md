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

- `check` 接受 `id`（3–80 位小写字母、数字、连字符）、`title`、`body`、`topics`、`images`（有序的本机 PNG 绝对路径）、`sources`、`scheduledFor`、`actor:{"sessionId":"实际 Gemini 会话标识"}`。样例时间格式是 `2030-01-02T19:00:00+08:00`。每条来源提供 `title` 和 `evidence`，再给无凭据的 HTTPS `url` 或本地证据正文 `text`。检查会固化本次文图并返回 `digest`。
- `preview` 接受 `id,digest,actor`，会操作真实创作中心。提交确认过的稿件前先取得对应的操作授权。麦田负责验证专用 Chrome 归属、创作者昵称、所选图片的内容和顺序、正文、标题、话题与定时设置。看到 `editor_verified` 才算成功，稿件此时留在编辑器。
- `submit` 接受 `id,digest,actor,authorizationRef`。授权引用应能回溯到用户明确批准的稿件、账号和时间。HTTP 202 仅表示开始。轮询 `GET /api/xhs/publishing?id=原ID`，看到 `scheduled` 才能报告平台已定时。
- `verify` 接受 `id,digest,actor`。核对历史记录时传该旧 `id` 和 `actor` 即可。它读取原提交凭证和平台状态。旧稿已有定时、状态待查或审核未通过时查原记录，避免重新提交与重建。
- `submitted_unconfirmed` 要继续查原记录。`review_rejected` 要保存具体审核提示并报给用户。`creator_published` 是创作中心已发布但匿名公开页待核验，`published` 是另有公开页证据。旧账本中已经记为发布的状态带有 `source:legacy`。

遇到登录、扫码或平台页面变更时，把原 ID 和状态回报给用户，由本人完成验证。用户的登录信息保留在专用浏览器。终端访问失败时先判断是否在 Mac 本机，浏览器失败后检查原窗口与提交回执。现有的旧 Codex 出稿计划与未来 Gemini 执行权限分别管理。

首次接手只运行上面的 GET，回复用户已读到的账号、三个档期和当前遗留状态，再讨论新内容方向。
