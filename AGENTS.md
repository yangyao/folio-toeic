# Agent 工作约定

- **界面与交互**：规范见 `DESIGN.md`「界面约束（组件与交互规范）」一节。任何 UI 改动先对照该节；新增交互模式先更新 `DESIGN.md` 再实现。
- **交付流程**：改动先在浏览器实测（截图验证）→ `npm run deploy:production`（输出须确认 Success 与 Version ID）→ commit + push。数据报告放 `notes/`；测试账号用 `e2e-*` 前缀，不要使用真实用户档案做自动化测试。
- **题库数据与构建**：见 `docs/BUILD.md`。`site/data` 成品已随仓库提交；改加工规则后重建并一并提交产物。
- **E2E 实测**：需要跑真实浏览器多账号测试时，严格按 `docs/E2E-PLAYBOOK.md` 执行（多 profile 机制、驱动命令、检查清单、环境坑）；测试技能定义见 `skills/toeic-e2e/SKILL.md`（遵循 Agent Skills 通用规范，识别它的工具会自动加载，不识别的按本条路径手动阅读）。
