# 本地运行与部署

## 部署到自己的 Cloudflare 账户

从 [README 的部署按钮](../README.md#自建一份-folio) 进入 Cloudflare，授权 GitHub，选择保存代码副本的仓库，再确认部署。Cloudflare 会为新站点创建 D1 数据库并更新仓库里的数据库绑定。构建命令 `npm run build` 会下载来源素材并生成试卷目录和题目文件；发布命令 `npm run deploy` 会建立学习记录表并发布网站。完成后打开控制台给出的站点地址即可。

如需手动部署，在自己的 Cloudflare 账户中创建 D1 数据库，将数据库 ID 填入 `wrangler.jsonc` 的 DB 绑定，再运行以下命令。

```sh
npm ci
npm run build
npm run deploy
```

## 本地开发

```sh
npm ci
npm run build
npx wrangler d1 migrations apply DB --local
npx wrangler dev
```

题库构建脚本依赖 Git、curl 和 Python 3。试题来自 [toeic-trainer](https://github.com/hairi0226/toeic-trainer) 和 [toeic-go 资源包](https://github.com/shinerio/toeic-go/releases/tag/v0.3.0)。少量照片题扫描页来自 [原始精读解析包](https://github.com/TastyHeadphones/TOEIC/tree/219d18b483ee24e089bd0d608768c2a541f9fc26)。题目、图片和音频沿用各自来源的使用说明。

主站维护用的域名、地区分流和数据库写入独立的 `wrangler.production.jsonc`，并通过 `npm run deploy:production` 发布。
