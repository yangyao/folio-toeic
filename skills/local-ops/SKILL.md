---
name: local-ops
description: 清点本机/内网机器的 frp 隧道、探测 frps 端口白名单、停启代理，以及定位生产发布所需的本机配置与 Cloudflare 凭据。当用户问「暴露了哪些服务」「还能绑多少端口」「停掉某个隧道」「为什么发布不了」时使用。机器专属信息不放本文件，见 .local/ops.md（模板 .local.example.md）。
---

# 本机与内网运维速查

**原则**：本 skill 只写通用流程，不写任何真实地址、token、账号。机器专属事实放 `.local/ops.md`（已 gitignore）。开始时若该文件存在，先读它；不存在就按下面的通用流程现场发现，不要猜。

## 清点 frp 暴露的服务

1. 找本机配置：`find ~ /etc /opt/homebrew/etc -type f \( -name 'frpc*.toml' -o -name 'frps*.toml' -o -name 'frpc*.ini' -o -name 'frps*.ini' \) 2>/dev/null`
2. 找真正运行的进程：`ps aux | grep -E '[f]rpc|[f]rps'`，注意 `-c` 指向的配置文件才是当前生效的。
3. 找守护服务：`launchctl list | grep -i frp`，再 `cat ~/Library/LaunchAgents/<label>.plist` 看 `ProgramArguments`、`EnvironmentVariables`（token 常在这里注入）。
4. 看日志确认代理是否真的注册成功：`grep -E 'proxy added|start proxy success|start error' <日志路径>`。
5. 汇总表格字段：代理名、类型、本地地址、远端地址、后端进程、状态。

SSH 到别的机器重复上述步骤。注意用户名可能不是本机用户名；先试密钥，再问用户密码，不要反复猜密码。

## 探测 frps 端口白名单与占用

服务端通常无法直接 SSH 读 `frps.toml`，用临时 frpc 实测：

1. 写临时配置（放在 `/tmp`，不要碰现有配置），`auth.token` 用已授权值，代理名用 `probe-<port>` 前缀，`localPort` 指向一个无关端口（如 1）。
2. 一次可注册多个 `[[proxies]]` 覆盖待探测范围，运行几秒后读日志：
   - `start error: port not allowed` → 不在白名单
   - `start error: port unavailable` → 白名单内但被占用（可能是 frps 自身或 dashboard）
   - `start error: port already used` → 已被其他代理占用
   - `start proxy success` → 空闲可用
3. **必须 kill 临时 frpc 并删除临时文件**；不要让它留在后台占端口。
4. 结论按「白名单范围 / 已占用 / 当前可用」三类给出，并说明是否有 per-client 代理数限制（一次性注册多个探针即可验证）。

## 停/启某个代理

- 停止并阻止 KeepAlive 重启：`launchctl bootout gui/$(id -u)/<label>`
- 恢复：`launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/<label>.plist`
- 只 `kill` 进程不够，`KeepAlive` 会把它拉起来。
- 停 frp 隧道不等于停本地后端服务；按需分别处理。
- 验证：公网侧 `curl` 该远端端口应连不上（000/超时）。

## 生产发布排障

1. `npm run deploy:production` 必须看到 `Success` 和 `Version ID`，缺一视为失败。
2. 报 `ENOENT: wrangler.production.jsonc`：该配置是 gitignored 的机器私有文件，从受信任的来源拷回仓库根目录（deploy 脚本依赖该路径）。
3. 报需要 `CLOUDFLARE_API_TOKEN`：本机没有 wrangler 登录。凭据在用户级配置（macOS 为 `~/Library/Preferences/.wrangler/config/default.toml`），可从已登录的机器复制过来；之后 `npx wrangler whoami` 应显示账号。**不要把 token 内容写进仓库或聊天记录。**
4. GitHub push 报 `Error in the HTTP2 framing layer`：用 `git -c http.version=HTTP/1.1 push`。
5. HTTPS 凭据在无界面 shell 读不到（macOS keychain `-25308`），或 22 端口被挡时，改用 GitHub 官方的 SSH over 443：在 `~/.ssh/config` 配 `Host github.com → HostName ssh.github.com / Port 443`，把公钥加到 GitHub，`ssh -T git@github.com` 验证，再把 remote 改成 `git@github.com:<owner>/<repo>.git`。这样不依赖 HTTPS token 或第三方镜像。
5. 发布后回归：线上 `version.txt` 与 commit 一致，`app.js` 含新代码特征串。

## 安全约束

- 公开仓库只提交方法；地址、端口占用、token、SSH 用户、凭据路径一律只在 `.local/`。
- 浏览器实测账号用 `e2e-*` 前缀，不碰真实用户档案。
- 临时代理、临时服务器、临时种子页面用完即删。
