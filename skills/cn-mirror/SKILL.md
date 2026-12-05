---
name: cn-mirror
description: 维护 folio-toeic 的中国大陆快速访问镜像站（hk.wwszxc.tax:33932）。当用户要求同步镜像、排查镜像过期、搭建或下线 CN 分流时使用。
---

# 中国大陆镜像站（可选旁路能力）

## 功能与定位

主站 `https://toeic.phpman.top` 由 Cloudflare Workers 托管；中国大陆直连 Cloudflare 较慢或不可达时，CN 访客会被自动分流到镜像站 `http://hk.wwszxc.tax:33932` 以获得快速访问。**这是可选的特殊场景能力**——大多数自建用户不需要；主站在未配置分流的环境下不受任何影响。

## 架构

```
CN 访客 ──302──▶ hk.wwszxc.tax:33932（frp 内网穿透）
                     │
                     ▼
        192.168.2.123（Mac mini）
        launchd 服务 com.yangyao.toeic-site
        node tools/dev.mjs @ :8766，checkout 位于 /Users/yangyao/folio-toeic
                     ▲
        launchd 服务 com.yangyao.toeic-update（每 300 秒）
        bash skills/cn-mirror/scripts/update-mirror.sh
        （git fetch → 测试 → 健康检查 → 切换，失败自动回滚）
```

主站侧的开关：`worker.js` 依据环境变量 `CN_LEARNER_ORIGIN`（配置于 `wrangler.production.jsonc`）对 `CF.country === 'CN'` 的导航请求发起 302。**删除该变量并重新部署即可整体下线分流**，主站其他功能不受影响。

## 初始化（新镜像机）

1. SSH 到镜像机，克隆本仓库到 `/Users/yangyao/folio-toeic`
2. 迁移素材：`references/`（full.zip、bank.db、listening-pages、toeic-trainer）与 `.venv`（Python + Pillow）
3. `npm ci --omit=dev`，然后重建题库：`.venv/bin/python tools/import_bank.py`
4. 安装 `~/Library/LaunchAgents/com.yangyao.toeic-site.plist`（program=`/opt/homebrew/bin/node tools/dev.mjs`，workingdir=checkout）与 `com.yangyao.toeic-update.plist`（bash 运行 `skills/cn-mirror/scripts/update-mirror.sh`，RunInterval 300 秒）
5. `launchctl bootstrap gui/$(id -u) <两个 plist>`，验证 `curl http://127.0.0.1:8766/style.css` 返回 200

## 日常运维

- 同步：正常情况下自动进行；手动触发则 SSH 到镜像机，在 checkout 里运行 `bash skills/cn-mirror/scripts/update-mirror.sh`
- 验证：`curl -s http://127.0.0.1:8766/style.css | grep -c '<最新版本的标记>'`（如某个新 CSS 规则）；公网侧 `curl -s http://hk.wwszxc.tax:33932/style.css` 同样校验（隧道带宽不稳定，大文件可能截断，重试即可）
- 日志：镜像机 `~/Library/Logs/folio-toeic-update.log`

## 故障排查

- **重建题库报 `references/full.zip` 符号链接 FileNotFoundError**（2026-12-05 起在需要重建的更新中复现）：不要纠缠符号链接，直接采用**全新克隆方案**——停两个 launchd 服务 → 旧 checkout 留档改名 → 全新克隆 → 迁移 `references/` 与 `.venv` → 重建 → 重新 bootstrap 服务（2026-12-05 验证通过）
- **同步后内容未变化**：先确认访客走的是镜像还是主站（CN 重定向只在导航请求时发生）；再比对镜像机 checkout 的 `git rev-parse HEAD` 与 GitHub main
- 服务管理：`launchctl print gui/$(id -u)/com.yangyao.toeic-site`；`launchctl kickstart -k gui/$(id -u)/com.yangyao.toeic-site` 重启

## 下线

1. 主站移除 `CN_LEARNER_ORIGIN` 变量并重新部署（`wrangler.production.jsonc`）
2. 镜像机 `launchctl bootout gui/$(id -u)/com.yangyao.toeic-update` 与 `com.yangyao.toeic-site`
3. checkout 可留档或删除（其中 `site/data` 与 `backups/` 已有仓库与本地副本兜底）
