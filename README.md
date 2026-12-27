# dsh-vercel-pass

为 **DeepSeek Harness（DSH）0.4** 提供独立的 **Vercel AI Gateway / Token Pass** 模型提供商、额度/用量查看、模型管理、消费报表和设置面板。

本项目参考了 MIT 许可的 [`dsh-cline-pass`](https://github.com/yhshzh/dsh-cline-pass) 的界面形态（设置页与额度卡），但模型接入改走 DSH 0.4 的 `ctx.piAiProviders.register()`，宿主与浏览器端均为独立实现；用法与接口遵循 Vercel 官方文档。完整第三方声明与上游许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 当前版本

- 版本：`0.1.7`
- 目标 DSH：`>=0.4.0-rc.1 <0.5.0-0`（开发与测试对照运行中的 `0.4.0-rc.1`）
- 运行环境：随 DSH 自带的 Node.js 24 即可；唯一运行时依赖 `@deepseek-ai/schemastery`（已声明在 `dependencies`，项目目录的 `node_modules` 自带）。

## 安装

### DSH 界面（推荐）

1. 打开 DSH 的 **插件** 页，选择 **添加插件**。
2. 输入 GitHub 仓库地址 `https://github.com/xiawenjie66/dsh-vercel-pass` 并安装。
3. 确认名为 `dsh-vercel-pass` 的插件行已启用并运行。若提示需要重启 DSH，请重启。
4. 打开 **设置 → Vercel Pass**，填入 Vercel AI Gateway API Key 并保存；也可提前通过 `AI_GATEWAY_API_KEY` 环境变量提供。
5. 在模型选择器里选择 **Vercel Pass** 及其模型开始会话。

> 也可以在终端用 DSH CLI 安装（profile 名称按需替换）：
> ```powershell
> dsh plugin --profile web add "git+https://github.com/xiawenjie66/dsh-vercel-pass.git"
> ```

本插件不会修改或替换 DSH 自带的 `vercel-ai-gateway` 提供商；两者可以并存。默认凭据引用都是 `AI_GATEWAY_API_KEY`，如果已经在模型页为 `vercel-ai-gateway` 保存过 Key，插件默认会解析同一份 DSH 凭据。

安装后，**设置 → 模型** 的提供商列表里会出现 `Vercel Pass` 卡片（带“自定义”标记）；完整的额度、模型与偏好设置仍在 **设置 → Vercel Pass** 页面。

### 本地安装与开发

在本地克隆仓库并安装运行时依赖：

```powershell
git clone https://github.com/xiawenjie66/dsh-vercel-pass.git
cd dsh-vercel-pass
npm install --omit=dev
```

然后在 DSH 的 **插件 → 添加插件** 中填写克隆后的本地目录并安装启用。也可以先执行 `npm pack` 生成 tgz，再通过本地包安装。运行要求 DSH `>=0.4.0-rc.1 <0.5.0-0`。

迁移到其他电脑时，API Key 和自定义配置不会随项目文件一起带走：

1. **API Key** 保存在 DSH 凭据库（`AI_GATEWAY_API_KEY`，本机 `.dsh/.credentials.yaml`），目标机器请在 **设置 → Vercel Pass** 重新填入，或设置同名环境变量。
2. **自定义模型、默认思考等级、额度开关等配置**保存在目标 profile 的 `cordis.patch.yml`，首次安装会回到插件默认值（9 个内置 featured 模型、默认思考等级 `high`）。

## 功能

| 类别 | 内容 |
|---|---|
| 模型接入 | 独立路由 `vercel-pass`；直连 `https://ai-gateway.vercel.sh/v1`；流式输出、工具调用、图片输入、推理过程与推理等级；内置 9 个 Token Pass featured 模型；可停用/添加任意 Vercel 聊天模型 ID，或从公开 `/v1/models` 目录搜索添加 |
| 额度/用量 | Token Pass 月度额度、5 小时窗口（Plus 自动隐藏）、AI Gateway 信用余额与累计消费；手动/自动刷新、缓存、旧读数保留与错误提示；输入框旁紧凑用量胶囊（仅当前会话选中的模型属于 `vercel-pass` 路由时显示，可在设置中关闭），点击展开明细浮层（月度/5 小时窗口进度、重置时间、余额与刷新按钮） |
| 设置面板 | 一级设置页 `Vercel Pass` 与模型页快捷卡；API Key 保存/替换/清除（DSH 凭据库）、默认思考等级、刷新间隔、用量条开关、模型管理、中英文界面、保存后插件热更新 |
| 消费报表 | 调用 `GET /v1/report`，按模型/日期/提供商/凭据类型汇总花费与 token；需要 Pro/Enterprise 付费套餐（Hobby 与 Pro 试用会 403） |
| 请求历史 | 仅记录经 `vercel-pass` 的本地请求元数据（模型、等级、token、耗时、状态、生成 ID），最多 100 条、内存保存、不保存提示词或回复 |

### 0.1.5 修复

- **并发写丢失**：多标签页/多客户端同时执行面板动作（如连续停用多个模型）时，后提交的动作会覆盖先前动作的改动；现在宿主端把写动作串行化，逐个生效。
- 客户端 busy 标记竞态：两个动作并发时，先完成者不再提前清掉后完成者的进行中状态。
- `apiFetch` 请求头合并顺序加固；清理目录加载的无效参数与低效的筛选缓存依赖。

### 0.1.6 修复

- **用量胶囊按当前模型显示**：改为读取会话共享的模型目录，只在当前选中模型的提供商是 `vercel-pass` 时渲染；切换到其他提供商的模型（或同一路由以外的模型）后胶囊和浮层立即消失，切回 `vercel-pass` 时重新出现。此前的“插件启用即常驻显示”是误判，已撤掉。
- 插件清单补上显示名 `Vercel Pass`（`displayName` 与 `locale/*.json` 的 `meta.title` 一致），避免界面按包名 `dsh-vercel-pass` 显示。

### 0.1.7 修复

- `@deepseek-ai/schemastery` 从 `devDependencies` 移到 `dependencies`：它是 `lib/schema.js` 真正在运行时 import 的模块，之前只声明为开发依赖，换机器重新安装依赖时可能缺失。
- README 补充“复制到其他电脑”的步骤和不可移植项（DSH profile 的 link 注册、API Key、用户配置）。

默认 featured 模型及思考等级（来自 Vercel 目录，档位值是发送给网关的参数）：

- `deepseek/deepseek-v4.1-flash`、`-1017`、`-1214`：`off→none / low / high / max`
- `zai/glm-5.3`、`zai/glm-5.3-flash`、`zai/glm-5.4`：`low / high / max`
- `moonshotai/kimi-k3`、`moonshotai/kimi-k3.1-pro`：`low / high / max`
- `amazon/ergo-1.0`：`low / medium / high / xhigh / max`

路由默认思考等级为 `high`（可在设置中改；只会提供所有已启用模型共同支持的档位）。fast 变体不默认列出，因为 Token Pass 不覆盖它们。

## 不在范围内

- 多账号账号池、轮询、客户端 Key 故障转移（标准 Key 的 Token Pass→Gateway 余额回退由 Vercel 服务端自动完成）。
- 上游渠道探测、固定、排除、区域限制。
- Agent 管理工具或本地代理进程。

Token Pass 的额度按团队共享，所有 Key 共用；其条款禁止通过多账号/多团队绕过限额或转售/代理访问，本插件不提供此类功能。

## 数据与安全

- API Key 存入 DSH 凭据服务，插件配置只保存凭据引用名 `apiKeyEnv`（默认 `AI_GATEWAY_API_KEY`），不保存明文。
- 浏览器只请求同源的 `/vercel-pass/api`，宿主端校验 owner 身份；上游请求在宿主完成，Key 不进入客户端或日志。
- `/v1/models` 是公开接口，无需 Key；`/v1/credits` 与 `/v1/report` 使用标准 AI Gateway API Key。Token Pass 专属 Key 可能无法读取团队账本，额度接口可能返回 403（面板会显示原因）。
- 模型目录元数据固定时点为 2026-12-27；设置里的“获取 Vercel 模型目录”会拉取最新公开 `/v1/models`。

## 配置（可选）

通常用设置面板即可。直接编辑 profile 的 `cordis.patch.yml` 时，插件行 id 为 `vercel-pass`，支持以下字段：

```yaml
- id: vercel-pass
  config:
    apiKeyEnv: AI_GATEWAY_API_KEY
    reasoning: high
    refreshIntervalSec: 30
    showUsagePill: true
    disabledFeatured:
      - zai/glm-5.3
    customModels:
      - id: anthropic/claude-sonnet-5
        name: Claude Sonnet 5
        contextWindow: 1000000
        maxTokens: 128000
        input: [text, image]
        reasoningEfforts: false   # 或 { low: low, high: high }
```

`customModels` 的结构与 `lib/catalog.js` 的模型记录一致，正常路径由设置页自动从 Vercel 目录生成。

## 开发与测试

```powershell
npm test
npm pack --dry-run
```

测试只使用注入的模拟 fetch 和模拟 DSH 上下文，不会读取你的 API Key、不会调用会消耗额度的接口。`npm test` 使用 `--test-isolation=none`，以兼容当前沙箱禁止子进程管道的情况。

目录：

```text
index.js             宿主入口：piAiProviders 注册、凭据、路由、历史观察
client.js            __ModuleLoader__ 浏览器插件：设置页、用量卡、报表、历史、用量条
lib/catalog.js       模型元数据、reasoning_options 转换、pi-ai 模型映射
lib/config.js        配置归一化、默认推理等级、provider profile
lib/gateway.js       /v1/credits、/v1/models、/v1/report 请求与归一化
test/                node:test 测试
locale/ docs/ icon.svg  插件展示元数据、详情文档与图标
```

## License

MIT
