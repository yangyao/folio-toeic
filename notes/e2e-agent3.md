# E2E 测试报告 — Agent 3（e2e-丙，负责 go-18 ~ go-25）

测试账号: e2e-丙（已确认 #learner-name 显示 "e2e-丙 · 切换"，未中途 reload）
环境: https://toeic.phpman.top（部署版），通过本地浏览器守护进程操作。
日期: 2026-12-05

## 核心结论（阻断级）

**go-18 ~ go-25 全部无法从 UI 进入，未能进行实际的逐题作答测试。** 证据链如下：

1. 首页「模拟考试」列表只渲染 go-1 ~ go-10（`[data-action^=paper]` 共 10 个：paper:go-1 … paper:go-10），go-11 ~ go-25 的卡片根本不存在。
2. 直接 URL 路由也被重定向：
   - `#/brief/go-18/1` → 被改写为 `#/brief/go-1/full`（页面标题 Test 01）
   - `#/brief/go-18/full` → 同样回到 `#/brief/go-1/full`
   - `#/brief/go-25/full` → 回到 `#/brief/go-1/…`（保留上一次 scope）
3. 源码原因（app.js，只读分析，未改动）：
   - `papers = Object.entries(bank.sets).filter(...rows.length===200 && rows.every((q,i)=>q.n===i+1 && (i<100?q.p<=4:q.p>=5)))`
   - 路由 `if(to==='brief'&&papers.some(([id])=>id===arg1))` —— 不在 papers 白名单内的 set 一律回落到 `papers[0]`（即 go-1）。

而实际数据文件（`data/sets/go-N.json`）内容为：
- go-11 ~ go-24：仅 98~100 题，全部是阅读题（Part 5:30 / Part 6:16 / Part 7:52~54），没有听力部分 → 不满足"200 题整卷"过滤器。
- go-25：仅 100 题，全部是听力题（Part 1:6 / Part 2:25 / Part 3:39 / Part 4:30），没有阅读部分 → 同样被过滤。

即：这 8 套在 catalog.json 里名字都存在（go-18="Test 18" … go-25="Test 25"），JSON 文件也能正常下载，但要么数据不完整（缺听力/缺阅读、不是 200 题），要么产品把它们设计为"半卷"却没有任何 UI 入口。两者必有其一是 bug。

## go-18 Part 1~4（听力）
- go-18/go-19/go-20/go-21/go-22/go-23/go-24 的 JSON 中完全没有听力题（parts 仅含 5,6,7），audio 字段均为空。
- 各 part 在 UI 中均无法进入（路由重定向到 go-1）。
- 结论行：原题号不适用|整套听力缺失且 UI 无入口|data/sets/go-18.json count=100 parts={5,6,7}；#/brief/go-18/full → #/brief/go-1/full

## go-18 Part 5（数据层面检查，UI 不可达）
- 30 题，均有 stem、4 个选项（badOpts=0）、有答案与解析字段；无 "[原书"/占位符文本。
- 结论行：无问题（数据层面）

## go-18 Part 6
- 16 题全部 stem 为空，依赖 group 材料：groups（如 GM18_m04_131）每组 4 题，材料文本存在（groups[id][0] 为完整英文材料），数据结构正常。UI 不可达，无法验证渲染。
- 结论行：无问题（数据层面，材料在 groups 中）

## go-18 Part 7
- 54 题分 19 个 group，材料文本完整，无占位符。UI 不可达。
- 结论行：无问题（数据层面）

## go-19 ~ go-24（各 part）
- 与 go-18 结构完全相同（count=100，P5:30/P6:16/P7:54，19 个 group，无音频、无图片引用，无占位符，选项均 4 个）。
- 各 part 在 UI 中均无法进入（同上路由重定向）。
- 结论行：听力部分（Part 1-4）整套缺失|UI 无入口|go-19..go-24.json parts={5,6,7}

## go-25 各 part
- Part 1: 6 题，stem 为空（图片题，符合预期），21 处 imgs 引用、11 张唯一图片全部可在 data/images/ 下正常下载（HTTP 200, image/webp）。
- Part 2: 25 题，无音频（Part 2 本身不放音，符合 TOEIC 规则，应用代码 q.audio 才渲染 audio 元素）。
- Part 3: 39 题分 13 组，Part 4: 30 题分 10 组；54 条音频引用（E26L_T2_Q0xx.m4a）经逐一 fetch 全部 200（content-length 正常，content-type audio/mp4）。
- 材料（对话/独白）在 groups 中文本完整，含 **W:**/**M:** 标记格式。
- UI 各 part 均无法进入（#/brief/go-25/full 被重定向）。
- 结论行：整套无法从 UI 进入|路由回落|#/brief/go-25/full → #/brief/go-1；数据与媒体文件本身完整无缺。

## 通用运行时回归（在可达的 go-1 上验证，证明流程本身健康）
- Part 1：4 选项、原题编号正确递增、confirm 文案正常（"开始新练习将取代尚未完成的进度。继续吗？" / "确定交卷？未作答的题目将计为错题。"）、交卷后进入 result 页、无 JS 报错（window.__errs 为空）、无横向溢出。
- Part 7：#passage 材料正常渲染，4 选项，无溢出。
- ⚠️ 环境限制（不确定是应用 bug）：守护进程浏览器中 `<audio>`（preload=metadata）readyState 始终 0、`<img loading=lazy>` 始终 complete=false / naturalWidth=0，而同页面 fetch 同一 URL 返回 200。同一浏览器里新建 `new Audio()` 也无法加载元数据。疑似无头/零尺寸窗口导致 lazy 加载不触发 + Range 请求被服务器忽略（Range 请求返回 200 全量）的组合环境问题，建议在真实浏览器人工复核音频/图片的 in-app 播放与显示。

## 总结

1. **[阻断] go-18 ~ go-25（以及 go-11 ~ go-17）在已部署版本中完全没有 UI 入口**：首页只列出 go-1~go-10，直接输入 brief URL 会被路由重定向回 go-1。根因是这些套题数据不是完整 200 题整卷（go-11~24 只有阅读 100 题，go-25 只有听力 100 题），被 app.js 的 papers 过滤器排除。需要产品/开发确认：是补齐数据（合成完整 Test 18~25），还是给"半卷"提供补充练习入口。
2. go-18~go-25 的数据文件本身质量良好：无占位符、无空选项、材料完整、go-25 的 54 条音频与 11 张图片资源全部存在且 MIME 正确。
3. 可达套题（go-1 抽查）的作答流程、confirm 文案、交卷、result、无 JS 报错、无横向溢出均正常。
4. 音频/图片在无头测试浏览器中无法加载（环境疑似问题），建议人工复核一次真实浏览器中的媒体播放。
