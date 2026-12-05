# Folio 托业模考

以完整试卷为单位的托业练习网站。支持分段计时、错题回顾、iPhone 主屏幕启动，以及按名字保存的云端学习档案。

## 本地运行

通过以下命令准备个人学习素材并启动网站。导入的题目、图片和音频沿用各自来源的使用说明。

```sh
npm ci
git clone --depth 1 https://github.com/hairi0226/toeic-trainer references/toeic-trainer
mkdir -p references
curl -fL https://github.com/shinerio/toeic-go/releases/download/v0.3.0/resources-full.zip -o references/full.zip
python3 -m venv .venv
.venv/bin/pip install Pillow
.venv/bin/python tools/import_bank.py
npm run dev
```

导入脚本会裁出 Test 01–10 每道照片题的独立图片。发行包缺少的七张扫描页取自 [原始精读解析包](https://github.com/TastyHeadphones/TOEIC/tree/219d18b483ee24e089bd0d608768c2a541f9fc26)，缓存在 references/listening-pages。

浏览器打开 http://127.0.0.1:8765 。开发服务将进度请求转发到正式站 D1，请使用独立的测试名字。

## Cloudflare

Worker 同时提供静态站点与进度 API，D1 绑定名为 DB。自行部署时，请在自己的账户创建 D1 并将配置中的 database_id 更新为对应 ID。准备好 site/data 后，运行以下命令应用数据库结构并发布。

```sh
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
```

在 iPhone 的 Safari 打开部署网址，选择“分享 → 添加到主屏幕”。首次做题时输入名字，换设备输入同名即可续做。同名档案允许共享读写。

大陆访客打开主站页面时会跳转至 CN_LEARNER_ORIGIN 配置的镜像。当前使用已验证的 HTTP 穿透地址，后续可直接换成 HTTPS 地址。所有入口的 /api/learner 请求都需到同一个 D1。

## 内网镜像更新

Mac mini 上的用户级 launchd 任务 `com.yangyao.toeic-update` 每 5 分钟检查 GitHub main；登录时也会检查。发布的代码应提交并推送至 main。更新器在临时目录安装生产依赖、运行测试、启动候选服务并探测 D1 接口，再快进镜像工作区，重启 `com.yangyao.toeic-site`。存在本地改动时跳过；题库导入脚本变动时重新生成镜像素材。日志位于 `~/Library/Logs/folio-toeic-update.log`。
