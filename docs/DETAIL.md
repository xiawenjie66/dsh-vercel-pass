# Vercel Pass

`dsh-vercel-pass` 为 DeepSeek Harness 0.4 注册一个独立的 `vercel-pass` 模型提供商，直连 Vercel AI Gateway，并提供 Token Pass 的额度、用量和设置界面。

## 模型接入

- 独立提供商路由 `vercel-pass`，不依赖或覆盖 DSH 自带的 `vercel-ai-gateway`。
- 在 **设置 → 模型** 的提供商列表中显示 `Vercel Pass` 卡片（需要在安装新版后重启 DSH）。
- 默认启用 Token Pass 覆盖的 9 个 featured 模型：DeepSeek V4.1 Flash（标准 / 1017 / 1214）、GLM 5.3 / 5.3 Flash / 5.4、Kimi K3 / K3.1 Pro、Amazon Ergo 1.0。
- 可停用任一款 featured 模型，或从 Vercel 公开目录添加其他聊天模型。
- 支持流式输出、工具调用、图片输入、推理过程显示和按模型声明的思考等级。
- 标准 AI Gateway Key 在 Token Pass 额度用尽或 5 小时窗口到限时由 Vercel 自动回退到 Gateway 信用余额；如需严格止付，可在 Vercel 创建 Token Pass 专属 Key。插件侧不做 Key 故障转移。

## 额度与用量

- 读取官方 `GET https://ai-gateway.vercel.sh/v1/credits`：Token Pass 月度剩余、5 小时窗口、重置时间、AI Gateway 信用余额和累计消费。
- 输入框旁的胶囊仅在当前会话选中的模型来自 `vercel-pass` 路由时显示，展示月度与 5 小时剩余百分比；点击展开额度明细浮层，可查看进度条、已用/额度、重置时间并点刷新；切换使用其他提供商的模型后自动隐藏。
- 支持手动刷新、自动刷新、宿主缓存、旧读数保留；出错时给出对应提示。
- **模型消费报表**：调用付费套餐可用的 `GET /v1/report`，按模型、日期、提供商或凭据类型汇总花费与 token。Hobby 和 Pro 试用套餐会得到 403，面板会解释原因。
- **最近插件请求**：本地内存只记录经 `vercel-pass` 路由的请求元数据（模型、思考等级、token、耗时、状态、生成请求 ID），最多 100 条，DSH 重启后清空；不保存提示词或回复。这是插件本地观测，不是 Vercel 云端的全部请求日志。

## 设置面板

在 **设置 → Vercel Pass** 中可以：

- 保存、替换或清除 API Key（存入 DSH 凭据库，仅宿主端解析；默认凭据引用 `AI_GATEWAY_API_KEY`）。
- 查看额度、余额和刷新状态。
- 设置默认思考等级、额度刷新间隔和输入框用量条的开关。
- 启用/停用 featured 模型、按 ID 添加模型、从 Vercel 模型目录搜索并添加模型。
- 查询模型消费报表、查看或清空本地请求历史。

## 不在范围内

本插件不包含多账号账号池、上游渠道探测/固定/排除、客户端 Key 故障转移、Agent 管理工具或本地代理服务。Vercel Token Pass 额度按团队共享；请不要用多账号/多团队绕过配额限制。

## 数据来源

- 模型元数据与推理档位：Vercel 公共模型目录 `https://ai-gateway.vercel.sh/v1/models`（内置 9 个模型固定于 2026-12-27）。
- 额度：`GET https://ai-gateway.vercel.sh/v1/credits`。
- 消费报表：`GET https://ai-gateway.vercel.sh/v1/report`。
