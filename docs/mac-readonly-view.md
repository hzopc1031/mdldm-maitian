# 麦田独立只读看板

适用于 Mac 18787。原 Windows 8787 远程访问代码继续独立运行，本功能没有引用或覆盖它。

## 访问与数据

Mac 上打开 [只读看板](http://127.0.0.1:18796/)，远程从专用 HTTPS 入口进入。只使用看板自己的访问码。访问码在这台 Mac 的用户私有目录，不能用 X、平台、服务器或原有网站的密码替代。退出后本次会话失效。浏览器刷新或关闭页面需要重新登录。公共电脑不保存访问码，用完退出。

| 页面 | 范围 |
| --- | --- |
| 选题中心 | 三个独立 X 账号按登录槽切换。采用工作台原有热度、分类、代表帖和角度逻辑。只输出来源帖节选，排除搁置、低信息与私有输入。自动标题会与本机自填标题不同 |
| 作品与流量 | 当前账号 X 和共用的小红书。只取已发布且链接可校验的作品。各指标按有读数的作品合计。横线为缺值，0 为确实读到零 |
| 每日趋势 | 按观测日汇总阅读。跨日差值只比较相邻两天相同平台、相同作品均有读数的部分。初次只有一天时保留横线 |
| 采样记录 | 自动采集启停状态、后续两轮和最近八轮摘要，只读 |

页面打开后每分钟左右在空闲时刷新，展示的是本机最新可读记录。手动刷新也不触发平台采集。服务端短缓存 12 秒。请求出错时，已加载页面明确标记上次读取时间。Mac 未开机、网络中断、用户未登录或 18787 不可用时无法获取新数据。云端没有看板数据副本。

## 本机部署

独立服务的程序副本位于 Mac 用户目录 `~/Library/Application Support/MaitianViewer/`。其中 `scripts/maitian-view-server.mjs`、`src/remote-view/`、`src/web/topics.js`、`src/web/topic-rank.js`、`src/web/topic-channels.js` 保持仓库相对路径。初始化使用 Node 执行 `scripts/maitian-view-server.mjs --init` 创建随机访问码，已存在时保留。用户目录权限 0700，访问码文件 viewer.key 权限 0600。命令本身不显示访问码。需要更换时只更新看板凭据并重启独立服务使所有会话失效。不要记录访问码、私钥、会话或登录内容。

- 用户 LaunchAgent `com.maitian.viewer` 仅监听 127.0.0.1:18796。`MAITIAN_VIEW_ORIGIN` 为完整 HTTPS 来源，不含尾斜线。本机入口与公网入口的会话独立。
- `com.maitian.viewer.tunnel` 使用 `scripts/maitian-view-tunnel.sh`、已核对的 SSH 主机指纹及独立密钥 tunnel-key。`MAITIAN_VIEW_SSH_HOST` 为目标主机。仅反向转发到服务器的 127.0.0.1:19796。断线后由用户服务重连。
- 只读进程使用本机三个固定 GET 入口获取已登录槽、按槽过滤的作品和选题。服务端构造允许输出的字段。仅接受精确的静态资源和 GET /view 查询。两条 POST 路由只用于只读登录和退出，无法向 18787 转发写入。浏览器会话只在内存，限制失败次数，30 分钟无操作退出，最长 8 小时。
- 更新前核对工作区、旧用户服务、凭据权限及用户目录的独立程序副本。跑 `node scripts/maitian-view-selftest.mjs` 和原有回归。在空闲时仅更换只读副本涉及的代码并重新加载本用户看板。不要覆盖用户密钥或重启 18787。

## 云端边界

独立的 `maitian-view.service` 使用非登录账户 maitian-web，运行专用 `/opt/maitian-view/caddy`。域名或 IP 由 `/etc/maitian-view/origin` 中的 MAITIAN_VIEW_HOST 指定，转发规则见 [Caddyfile](../scripts/maitian-view.Caddyfile)。使用独立存储目录，关闭管理端口和自动 HTTP 重定向。单独部署不更改系统 Caddy、Index Atlas、其他网关和 SSH 全局配置。

公网只读入口使用 TCP 443，自动 HTTPS 需证书机构能够从外部访问该端口。另有独立隧道用户 maitian-view，仅安装受限公钥，不允许交互 shell，监听限制于回环地址。18787、18796、19796 均不应通过公网入口直连。公网检验须验证证书链、匿名拦截、登录后三账号一致、写接口拒绝与退出失效。

回退时先停独立云端 maitian-view.service，再停 Mac 用户的 com.maitian.viewer.tunnel 与 com.maitian.viewer。若永久撤销，再移除该服务的授权和凭据。保留原网站和业务服务，不触碰其配置、端口、数据或证书。


## 公网 IP 与证书选择

腾讯云公网 IP 可能与网卡监听地址不同。IP 直连时客户端可能省略 SNI，独立网关通过 `default_sni` 选择 `MAITIAN_VIEW_HOST` 对应的证书。该设置仅用于单站点看板，保留原有 ACME 和 HTTPS 验证。若公网仍未返回证书，先核对签发日志和授权重试时间。

回归时运行 `python3 scripts/maitian-view-gateway-selftest.py`。可通过 CADDY 指定独立程序。测试使用临时回环端口、临时证书与保留的文档地址，在发送和省略服务器名称两种情况下校验 IP 与证书链，不联系签发机构，不修改系统信任或公网服务。实际公网验证还需用正常客户端检查未登录拦截、登录、数据隔离和退出。
