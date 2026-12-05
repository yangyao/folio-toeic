---
name: deploy
description: 部署或更新 folio-toeic（toeic.phpman.top / Cloudflare Workers），包括本地开发环境搭建、生产发布、镜像站同步。当用户要求部署、发布、更新站点或搭建本地环境时使用。
---

# 部署与本地开发

## 生产发布（日常）

```sh
npm run deploy:production
```

- 目标：toeic.phpman.top（Cloudflare Workers + D1）
- **必须确认输出出现 `Success` 与 `Version ID`**，缺少即视为失败，重跑
- 发布后 commit + push

## 本地开发

```sh
npm ci
npx wrangler d1 migrations apply DB --local
npx wrangler dev
```

本地服务 http://127.0.0.1:8765，`/api/learner` 请求由 `tools/learner-proxy.js` 转发到生产 D1。

## 首次自建部署（新 Cloudflare 账户）

从 README 的部署按钮进入 Cloudflare 授权部署，或手动：创建 D1 数据库 → 将数据库 ID 填入 `wrangler.jsonc` 的 DB 绑定 → `npm ci && npm run build && npm run deploy`。`npm run build` 会下载来源素材并生成题库；`npm run deploy` 会执行 D1 迁移并发布。

## 镜像站（中国大陆访客分流）

- 镜像：http://hk.wwszxc.tax:33932，由 192.168.2.123（Mac mini）的 launchd 服务 `com.yangyao.toeic-site` 托管，checkout 位于 `/Users/yangyao/folio-toeic`
- 自动更新器 `com.yangyao.toeic-update` 每 300 秒执行 `tools/update-mirror.sh`（拉取 → 测试 → 健康检查 → 切换，失败自动回滚）
- 手动同步：SSH 到镜像机后在 checkout 里运行 `bash tools/update-mirror.sh`。若重建题库报 `references/full.zip` 符号链接错误，直接采用「停服务 → 旧目录留档 → 全新克隆 → 迁移 references 与 .venv → 重建 → 启动」的方案（2026-12-05 验证通过）
- 生产 `worker.js` 会对 CN 访客发起 302 到镜像；若决定放弃镜像，需删除该重定向逻辑

## 生产配置备忘

- 主站维护配置独立于 `wrangler.production.jsonc`（域名 toeic.phpman.top、地区分流 `CN_LEARNER_ORIGIN`、独立数据库绑定）
- 用户进度快照历史在 D1 的 `progress_history` 表（保留 20 版），可随时回滚
