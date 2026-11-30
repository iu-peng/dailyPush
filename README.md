# DailyPush

DailyPush 从 Open-Meteo 获取天气和空气质量，为每个城市生成一张 PNG，并通过企业微信群机器人推送。默认城市是山西运城，默认版式为已验收的 iPhone 14 竖屏。项目使用 Node.js 22、TypeScript、原生 HTML 和 SVG、Playwright Chromium，以及 GitHub Actions 标准 Linux Runner。

## 安装与预览

```sh
npm ci
npx playwright install chromium
npm run preview -- --city yuncheng
```

真实预览生成独立 HTML 和 PNG。默认单城市文件为 `output/weather-iphone14.html` 和 `output/weather-iphone14.png`。多城市配置会在文件名中加入城市 ID。真实预览入口只负责取数和渲染，正式发送由独立命令执行。

```sh
npm run dev
npm run preview:mock
npm run preview:mock -- --theme rainy
npm run preview:mock -- --theme snowy
npm run preview:mock -- --theme extreme
```

[本地预览](http://127.0.0.1:4173/)默认显示 iPhone 14 模拟卡片。URL 接收 `layout=iphone14|compact|standard|detailed` 和 `theme=sunny|rainy|snowy|extreme`。生成的 HTML 内嵌字体、样式和 SVG，可直接离线打开。Noto Sans SC 字体以 SIL Open Font License 提供，许可证随 HTML 一同嵌入。

| 版式 | 默认 PNG 尺寸 | 内容 |
| --- | --- | --- |
| iPhone 14 | 1170×2532 | 通栏天气头图、逐时和七日趋势、两列生活指数 |
| Compact | 1080×1080 | 五个逐时温度点、七日趋势、降水和穿衣速览 |
| Standard | 1080×1350 | 七个逐时温度点、七日趋势、四项生活指数 |
| Detailed | 1080×1920 | 延伸至 22:00 的逐时天气、逐时降水概率、八项生活指数 |

## 配置

编辑 `config.json`。每个城市包含唯一的 `id`、中文名称、经纬度，亦可设置省份和城市时区。未填写城市时区时使用项目时区。正式运行直接使用固定经纬度。

| 配置项 | 默认值 | 作用 |
| --- | --- | --- |
| `weather.enabled` | `true` | 开关真实天气任务 |
| `weather.forecastDays` | `7` | 当天起的预报天数，可设 1–7 |
| `weather.layout` | `iphone14` | 选择正式预览与发送的版式 |
| `weather.render.preferredSizeKB` | `500` | 大小提醒阈值 |
| `weather.render.maxSizeKB` | `2048` | 原始 PNG 上限，超过时尝试无损压缩和等比例降分辨率 |
| `weather.render.width` 和 `height` | 未设置 | 同时填写以覆盖所选版式的输出尺寸，内容等比缩放，比例不同时留边 |

当前天气和逐时预报按城市时区对齐。空气质量缺失时显示暂无数据，核心天气缺失时该城市本次任务失败。提醒由高温、降水、降温、风力、昼夜温差和紫外线等规则产生，属于生活建议。空气质量为模型估算，使用 US AQI 标准。

## 企业微信

将 `.env.example` 复制为本地 `.env`，将测试群或正式群机器人的完整地址填入 `WECOM_WEBHOOK`。密钥只放在本地环境或 GitHub Actions Secret。

```sh
npm run preview:mock
npm run test:wecom -- --layout iphone14
npm run push:weather -- --city yuncheng
```

`test:wecom` 每次发送一张生成过的模拟样张。它默认选择晴天 Standard 版，传入 `--layout iphone14` 发送竖屏版，传入 `--theme rainy` 等参数切换主题。请在手机端和电脑端查看同一条消息，核对直接可读的内容与点击后的清晰度。

`push:weather` 获取当前真实天气，并为每个本次选中的城市发送一张图片。发送得到明确的 HTTP 429 限流时可短暂等待后重试一次，网络超时等确认不明的情况请先检查群聊。企业微信根据客户端规则生成聊天缩略图。

## GitHub Actions

1. 将源码和 `.github/workflows/weather.yml` 提交到所选私有仓库的默认分支。保留 `.gitignore`，确保本地 `.env` 未进入提交。
2. 在仓库 **Settings → Secrets and variables → Actions** 中添加 Repository Secret `WECOM_WEBHOOK`。
3. 在 **Actions → DailyPush weather → Run workflow** 处手动触发，保持 `send` 关闭以验证真实天气预览，查看运行日志与 Artifacts。
4. 需要手动发送时开启 `send`。定时执行使用 `30 23 * * *`，对应北京时间每天 07:30，运行可能排队。PNG Artifact 保留 3 天。

工作流使用 Ubuntu 标准 Runner、Node.js 22、Chromium 和 Noto CJK，作业超时 12 分钟。私有仓库使用账号内含的 Actions 额度，避免为该任务开通额外付费用量。[GitHub Actions 用量说明](https://docs.github.com/en/actions/concepts/billing-and-usage)

## 验证与模块

```sh
npm test
npm run typecheck
npm run build
```

测试使用模拟接口或测试数据。代码按数据源、天气任务、HTML/SVG 渲染和企业微信通道组织。新增内容可以在 `src/sources/`、`src/tasks/` 和 `src/renderers/` 下建立对应模块并复用发送通道。

- [Open-Meteo 天气预报](https://open-meteo.com/en/docs) · [Open-Meteo / CAMS 空气质量模型](https://open-meteo.com/en/docs/air-quality-api)
- [英国 Met Office 蒲福风力表](https://weather.metoffice.gov.uk/guides/coast-and-sea/beaufort-scale)
- [企业微信图片发送规范](https://developer.work.weixin.qq.com/document/path/99110)
