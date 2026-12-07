# Agent 工作约定

- **界面与交互**：规范见 `DESIGN.md`「界面约束（组件与交互规范）」一节。任何 UI 改动先对照该节；新增交互模式先更新 `DESIGN.md` 再实现。
- **交付流程**：改动先在浏览器实测（截图验证）→ `npm run deploy:production`（输出须确认 Success 与 Version ID）→ commit + push。数据报告放 `docs/`；测试账号用 `e2e-*` 前缀，不要使用真实用户档案做自动化测试。
- **题库数据与构建**：见 `skills/build-data/SKILL.md`。`site/data` 成品已随仓库提交；改加工规则后重建并一并提交产物。
- **部署与发布**：见 `skills/deploy/SKILL.md`（生产发布、本地开发）。
- **CN 镜像站**：见 `skills/cn-mirror/SKILL.md`（中国大陆快速访问分流的可选旁路：同步、排查、下线）。
- **本机私有信息**：机器专属配置、地址、凭据一律放 `.local/`（已 gitignore，模板见 `.local.example.md`），不得写进公开文档或 skill；清点/探测/发布流程见 `skills/local-ops/SKILL.md`。
- **E2E 实测**：需要跑真实浏览器多账号测试时，测试技能定义见 `skills/toeic-e2e/SKILL.md`（遵循 Agent Skills 通用规范，识别它的工具会自动加载；不识别的按该路径手动阅读，其中 `runbook.md` 是完整执行手册）。
