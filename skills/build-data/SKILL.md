---
name: build-data
description: 为 folio-toeic 重建或修改题库数据（site/data）。当用户要求重建题库、更新题目数据、修改导入规则、审计 bank.json 或更换题库源时使用。
---

# 题库数据构建

## 数据架构

`site/data/` 是提交进仓库的**成品数据**（bank.json、36 个分册 JSON、AAC 音频、图片），克隆即完整可用。日常开发与部署不需要它以外的任何东西。

`references/` 是**构建工作目录，不提交**：`tools/build-assets.sh` 会自动从外部源下载素材（toeic-trainer checkout、full.zip 题库包）到该目录，`tools/import_bank.py` 再加工出 `site/data/`。仅当修改加工规则或更换题库源时才需要重建；构建输入 `tools/extra_explanations.json`（补写解析）随仓库提交。

## 重建流程

```sh
bash tools/build-assets.sh          # 下载外部源到 references/
.venv/bin/python tools/import_bank.py   # 加工出 site/data/（音频自动转码 AAC）
```

需要 Python 3 + Pillow（项目根 `.venv/` 已配置）；macOS 自带 `afconvert` 用于音频转码。

## 数据规范

- 试卷命名：Test 01–10 为听力+阅读完整整卷，出现在模考列表；其余为专项或迷你材料——阅读专项 01–14（go-11–24）、听力专项 01（go-25）、拓展专项（go-0）、迷你试卷 01–06（day1–6，混合阅读题型 24 题小卷）。进度按 set id 关联，**不可更改 id**。
- 媒体一律 AAC (.m4a)（iOS Safari <18.4 不支持 Ogg）。
- 导入含防回归断言：占位材料必须有关联页图、题目 ID 唯一、答案在选项内、音频图片文件存在。
- 重建完成后，把变化的 `site/data/` 一并提交（构建是确定性的，无数据变化则不提交）。
- 云端进度：每个学习者单行最新快照 + `progress_history` 保留最近 20 版（`migrations/0002_progress_history.sql`）。改动保存逻辑时不得丢弃归档步骤。`backups/` 存有全量导出（已 gitignore，含真实用户数据，勿入仓库）。

## 词组数据

`site/data/phrases.json`（词汇本「核心词组」页签）由 `tools/build_phrases.py` 从 Hugging Face 数据集 [kknono668/toeic-vocab-tw](https://huggingface.co/datasets/kknono668/toeic-vocab-tw)（**CC BY-SA 4.0**）生成：

- 源文件缓存在 `references/phrases-source/toeic_vocabulary.json`（gitignored）；缺失时 `--fetch` 自动从镜像（hf-mirror.com，回退 huggingface.co）下载，并做大小 + SHA-256 校验。
- 筛选口径：多词词组（≥2 个英文单词）且星级 ≥4；繁体释义/分类转简体（OpenCC）；规范化去重；每主题 ≤60 条均分分块（当前 1,056 条 / 24 主题）。
- 重建：`.venv/bin/python tools/build_phrases.py`。确定性构建，产物随仓库提交；`phrases.json` 的 `meta` 带来源与授权标注（CC BY-SA 要求署名与相同方式共享，不得移除）。
- `.venv` 依赖 `Pillow` 与 `opencc-python-reimplemented`。

## 原始素材来源

外部源地址：toeic-trainer https://github.com/hairi0226/toeic-trainer ，full.zip https://github.com/shinerio/toeic-go/releases/download/v0.3.0/resources-full.zip 。听力原书扫描页来自 https://github.com/TastyHeadphones/TOEIC/tree/219d18b483ee24e089bd0d608768c2a541f9fc26 。题目、图片和音频沿用各自来源的使用说明。
