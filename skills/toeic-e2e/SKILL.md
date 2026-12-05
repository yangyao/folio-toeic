---
name: toeic-e2e
description: 对 folio-toeic（托业刷题应用，toeic.phpman.top）执行真实浏览器多账号 E2E 测试。当用户要求测试、回归、检查本项目的功能、题库、音频、排版时使用。
---

# Folio 托业应用 E2E 测试

## 必读

1. 先读 `AGENTS.md`（工作约定），再严格按本目录的 `runbook.md`（多 profile 实测手册：登录流程、驱动命令、检查清单、环境坑、并行策略）执行。
2. 测试账号一律用 `e2e-*` 前缀，绝不使用真实用户档案（曾有测试覆盖真实用户进行中考试的事故）。
3. 浏览器控制用 kimi-webbridge skill。

## 快速参考

- 站点：https://toeic.phpman.top（生产，Cloudflare Workers）；国内 CN 访客会被重定向到镜像 http://hk.wwszxc.tax:33932（由 192.168.2.123 的 launchd 服务每 5 分钟自动同步，若内容过期见 `skills/cn-mirror/SKILL.md`（在镜像机 192.168.2.123 的 /Users/yangyao/folio-toeic 执行 skills/cn-mirror/scripts/update-mirror.sh））。
- 数据完整性可先用 Python 对 `site/data/bank.json` 做静态审计（字段完整、文件存在、占位材料有图），再进浏览器实测。
- 报告写入仓库 `notes/`，完成后合并汇总到 `docs/`。
