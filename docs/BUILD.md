# 题库数据与构建

`site/data/` 是提交进仓库的**成品数据**（bank.json、分册 JSON、AAC 音频、图片），克隆即完整可用。日常开发与部署不需要它以外的任何东西。

## 构建管线

```
references/          构建工作目录（不提交，可随时删除）
 ├─ full.zip         外部资源包：SQLite 题库 + Ogg 音频 + 图片
 ├─ toeic-trainer/   外部源仓库：迷你试卷与专项题
 └─ listening-pages/ 听力原书页扫描
        │  tools/import_bank.py（校验、转码 AAC、关联页图、合并解析、命名）
        ▼
site/data/           成品数据（随仓库提交）
```

`tools/build-assets.sh` 负责把外部源下载到 `references/`（clone toeic-trainer、下载 full.zip）。仅当修改加工规则（`tools/import_bank.py` 等）或更换题库源时才需要重建；构建输入 `tools/extra_explanations.json`（补写解析）随仓库提交。

重建命令：`bash tools/build-assets.sh && .venv/bin/python tools/import_bank.py`（需要 Python 与 Pillow，见 `tools/`）。

## 数据规范

- 试卷命名：Test 01–10 为听力+阅读完整整卷，出现在模考列表；其余为专项或迷你材料——阅读专项 01–14（go-11–24）、听力专项 01（go-25）、拓展专项（go-0）、迷你试卷 01–06（day1–6，混合阅读题型 24 题小卷）。命名逻辑在 `tools/import_bank.py`，进度按 set id 关联，**不可更改 id**。
- 导入含防回归断言：占位材料必须有关联页图、题目 ID 唯一、答案在选项内、音频图片文件存在、音频一律 AAC。
- 云端进度：每个学习者单行最新快照 + `progress_history` 保留最近 20 版（`migrations/0002_progress_history.sql`）。改动保存逻辑时不得丢弃归档步骤。`backups/` 存有全量导出。

## 原始素材来源

外部源地址（亦见历史文件 ref.txt）：toeic-trainer https://github.com/hairi0226/toeic-trainer ，full.zip https://github.com/shinerio/toeic-go/releases/download/v0.3.0/resources-full.zip 。

两个参照专案的题库来源：toeic-trainer 版本 64212e5 提供 239 题，toeic-go（v0.3.0 发行包 full.zip）提供 4,619 题。发行包 README 将学习素材用途列为个人学习与备考交流。题干、解析及听力原文沿用来源语言。

如需重新下载素材，执行 `bash tools/build-assets.sh`（会 clone toeic-trainer 并下载 full.zip）。`references/` 位于 .gitignore 中，删除后可由该脚本完整重建。
