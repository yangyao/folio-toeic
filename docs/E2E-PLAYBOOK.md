# E2E 测试手册（多 profile 实测）

本文沉淀 2026-12 MVP 验证（见 `docs/e2e-final-report.md`）中验证有效的测试方法。目标：用真实浏览器以多个学习者账号并行实测，发现数据缺陷、媒体播放、布局与交互问题。

## 核心机制：一个浏览器，多个账号

- 通过本地 WebBridge 守护进程（`http://127.0.0.1:10086`，skill: kimi-webbridge）控制真实浏览器。每个任务用独立的 `session` 名 → 各自独立标签页。
- **学习者档案存在标签页内存里**，`localStorage`（`folio.learner.name`）只在页面加载时读取一次。因此：多个标签页可同时登录不同账号互不干扰，**前提是登录后绝不 reload**——任何一方刷新都会覆盖 localStorage，刷新方需重新登录。
- 已知教训：曾有测试覆盖了真实用户进行中的考试（详见 docs/e2e-final-report.md）。测试一律用 `e2e-*` 前缀账号，绝不使用真实档案。

## 浏览器驱动要点

统一走 `curl -s -X POST http://127.0.0.1:10086/command -H 'Content-Type: application/json' -d '{"action":"…","args":{…},"session":"<任务名>"}'`。

| 动作 | 命令 |
|---|---|
| 登录 | click `#learner-name` → 新账号用 fill 填 `#learner-form input[name=name]` 后 click `.primary`；老账号直接点 `#learner-list` 里同名按钮 |
| 进入某卷某 Part | evaluate `location.hash="#/brief/go-N/P"`（P 为 1-7 或 full/listening/reading），600ms 后 click `[data-action^='begin']` |
| 处理 confirm | evaluate 会因 confirm 阻塞报错——预先知道会弹时改用 `dialog` action（accept/dismiss） |
| 作答 | click `#question .option`（每题 4 项，Part 2 为 3 项属正常），再 click `[data-action='next']`；卷尾 next 弹交卷 confirm |
| 截图 | screenshot 支持 `path` 与 `selector`；**顶层 dialog 元素截图会失败**（无布局盒），改截全页 |

## 检查清单（每题）

1. 选项数量：4（Part 2 为 3）
2. 听力题（Part 1-4）：存在 `<audio>`；后台标签页 `play()` 会被自动播放策略拦截，改用 `fetch` + `decodeAudioData` 验证可解码与时长
3. 题干/材料：Part 3-7 应有 `.english` 或 `#passage`；`#passage` 文本不得以 `[原书` 开头（占位符）
4. 图片：`loading="lazy"` 在后台标签页不触发加载，改用 `createImageBitmap` 或 fetch 校验
5. 布局：`document.body.scrollWidth <= window.innerWidth + 2`
6. JS 错误：首次 evaluate 挂 `window.__errs=[];window.onerror=(m)=>window.__errs.push(m)`

## 已知的环境坑

- **截图竞态**：CSS 过渡（如抽屉 250ms 滑入）期间截图会拍到中间帧；后台标签页过渡被节流，evaluate 后至少等 600ms 再截，并以 evaluate 读几何信息为准
- **后台标签页节流**：动画、定时器、媒体加载全部受影响——媒体验证用上面提到的替代方案
- **顶层数据流**：`#learner-dialog` 等顶层 dialog 的元素级截图不可用
- 考试模式（整卷/听力/阅读）不即时显示对错反馈；练习模式（单 Part）选择后立即揭示

## 并行策略

- 3 个 Agent × 3 个标签页 × 3 个账号，按卷号分段（如 go-1~9 / go-10~17 / go-18~25）
- 每套每 Part 抽样 ≥5 题（Part 3/4 各 8 题，重点验音频）；连续 10 题无新问题可跳段
- 总时长控制在 40 分钟/Agent；报告写入 `notes/` 或 `docs/`，最后合并
- 静态审计先行：用 Python 全量校验 bank.json（字段完整、文件存在、占位材料有图），能在不进浏览器的情况下抓住大多数数据问题
