# X 多账户只读接口

麦田在 Mac 本机使用 `http://127.0.0.1:18787/api/x-read/`。各端点均要求 `Origin: http://127.0.0.1:18787` 和本机直连，POST 请求用 `Content-Type: application/json`。先查契约，从 `accounts` 选一个已确认登录的独立槽位。每次 POST 传实际 `accountId` 和会话 `actor`。服务在该槽位的专用 Chrome 核对 `/home` 当前账号，再访问目标页面。调用完成后清理本次自有页面或窗口。

```sh
base=http://127.0.0.1:18787
curl -sS -H "Origin: $base" "$base/api/x-read/contract"
curl -sS -H "Origin: $base" -H 'Content-Type: application/json' \
  --data-binary @x-read-request.json "$base/api/x-read/post-replies"
```

## 接口与请求

| 方法与路径 | 输入及限制 |
| --- | --- |
| `GET /api/x-read/contract` | 读取可选 `accounts[]`（`id`、`label`、`handle`）、端点和限额 |
| `POST /api/x-read/post-replies` | `postUrls` 为 1–10 个本账号原帖，`limitPerPost` 为 1–20，缺省 20 |
| `POST /api/x-read/feed` | `source` 选 `home_for_you`、`home_following`、`search_latest`、`search_top` 或 `list`，`limit` 为 1–50，缺省 30 |
| `POST /api/x-read/metrics` | `includeProfile` 缺省为 `true`，`postUrls` 最多 10 个公开帖。关闭主页读取时至少传一个帖子 |
| `POST /api/x-read/profiles` | `handles` 为 1–10 个公开 X 用户名。可带 `@`，按小写去重并保留首次出现的顺序 |

帖子链接为无查询参数的 `https://x.com/<handle>/status/<数字ID>`。两种搜索来源均使用非空 `query`，最多 200 字符，支持相同的 `limit`、`lang` 和 `blueVerifiedOnly`。`search_latest` 读取「最新」标签。`search_top` 读取「热门 / Top」标签，原样将 `query` 传给 X，可直接包含 `since:YYYY-MM-DD` 等原生搜索语法。名单来源使用 `listUrl`，格式为 `https://x.com/i/lists/<数字ID>`。首页两类来源可省略 `query` 和 `listUrl` 或传空字符串。信息流 `blueVerifiedOnly` 缺省 `true`，`lang` 缺省 `zh`，也可传 `all`。未标语言的帖子用可见正文中的汉字与日、韩文字特征作有限判断。

以下请求可用在实际选择的账号和稿件，`sessionId` 填调用方当前会话。

```json
{
  "accountId": "x-a5c781149a2044acec18eccb",
  "actor": { "runtime": "other", "name": "Gemini", "sessionId": "actual-session", "basis": "declared" },
  "postUrls": ["https://x.com/sukicode/status/2126724588638011527"],
  "limitPerPost": 20
}
```

`feed` 和 `metrics` 使用相同的 `accountId` 与 `actor`。其余字段分别如下。

```json
{"source":"search_latest","query":"AI lang:zh","limit":15,"blueVerifiedOnly":true,"lang":"zh"}
```

```json
{"source":"search_top","query":"AI since:2026-11-29","limit":15,"blueVerifiedOnly":true,"lang":"all"}
```

```json
{"includeProfile":true,"postUrls":["https://x.com/sukicode/status/2126724588638011527"]}
```

`profiles` 请求示例。请用契约中所选登录槽的 `accountId` 和实际会话信息。

```json
{
  "accountId": "x-a5c781149a2044acec18eccb",
  "actor": { "runtime": "other", "name": "Gemini", "sessionId": "actual-session" },
  "handles": ["mingzi206", "leaf_sanren"]
}
```

## 回执

- 读取成功返回 `ok`、`accountId`、`handle` 及 `sampledAt`。回复结果在 `posts[].replies`。回执给出 `rootUrl`、`commentUrl`、`parentUrl`、`authorHandle`、`authorName`、`isBlueVerified`、`content`、`createdAt`、`isSelf` 和 `alreadyRepliedByAccount`。逐条核对评论详情页的原帖和直接父对象。只返回关系已证实的评论，无法核实的条数在原帖的 `unresolved`。按采样内的可见时间降序排序。
- 信息流结果在 `posts`。每条有 `url`、作者、蓝 V、正文、`createdAt`、`metrics`、`hasMedia`、`isRetweet`、`isReply` 和 `alreadyRepliedByAccount`。正文为页面可见纯文本，有“显示更多”时 `isTruncated` 为真。蓝色徽章只取渲染证据，无法识别时为 `null`。这是时间线或搜索结果的有限样本，`scanned` 是采样的可见帖数。`search_top` 保留页面可见的热门排序，其余来源按发布时间降序。两种搜索的回执字段一致。调用方可用公开名单缩小博主范围，再根据正文和互动指标选帖。
- 两类结果的回复判断仅基于可见证据。确认本账号的直接回复时报 `true`，页面明确显示零回复时报 `false`，其余为 `null`。发评论时仍使用原有 `/api/comments` 的独立发送与去重流程。回复评论使用 `rootUrl` 为原帖、`targetUrl` 为 `commentUrl`。评论主帖时两个字段用同一个帖子 `url`。
- 指标的 `profile` 有 `handle`、`followers`、`following`、`postsCount`、`isBlueVerified`。每个 `posts` 条目有 `url`、`createdAt`、`views`、`likes`、`replies`、`reposts`、`quotes` 和 `bookmarks`。显示不到的值为 `null`，完整数优先于页面缩写。网页显示缩写时按其精度换算。
- 批量主页结果在 `profiles`，每项为 `{handle, followers, following, isBlueVerified}`。顶层 `handle` 是实际登录账号。单个指标抓不到时为 `null`。主页不可见或无法确认时保留该 `handle`，三个指标均为 `null`。登录、验证、速率限制和浏览器错误沿用接口错误回执。

发布、评论、登录、采集或另一个读取请求占用麦田时返回 `409 BUSY`。账号失效、身份不符、人机验证、速率限制、目标不可见或无法确认会话时返回明确的错误码和 `needsAttention: true`。局部回复关系无法确认时看 `unresolved`，所有候选均不可核验时返回 `X_THREAD_UNCONFIRMED`。接口不会重新发起已经失败的请求。

无人值守调用属于 X 的自动化规则适用范围。平台规则列出了对网页脚本自动化的限制。 [X 自动化规则](https://help.x.com/en/rules-and-policies/x-automation)
