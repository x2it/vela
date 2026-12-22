# Vela · 夜航 —— 本地优先的 Linux / Windows 系统运维工具

> 浏览器控制台 + 本机 Node.js Agent + MCP 开放层。所有操作在本机执行，数据不出机器。
> **数据全部来自系统真实读取**：Linux 走 `/proc`、`/sys`、cgroup 与文件系统；Windows 走 PowerShell/CIM、注册表与 Win32 API。不含模拟数据。

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-%E2%89%A520-339933">
  <img alt="Runtime deps" src="https://img.shields.io/badge/runtime%20deps-0-brightgreen">
  <img alt="Platforms" src="https://img.shields.io/badge/platform-Linux%20%7C%20Windows-4a90d9">
</p>

## 平台支持

| 平台 | 数据来源 | 能力侧重 |
|---|---|---|
| **Linux** | `/proc`、`/sys`、cgroup、文件系统 | 运行环境识别（容器 / 物理机 / 虚拟机）、cgroup 真实配额、inode、挂载点、目录文件扫描统计、缓存与产物清理、进程排行、安全裁决 |
| **Windows** | PowerShell / `Get-CimInstance`、注册表、Win32 API、`icacls` | 系统与硬件信息、驱动清单与清理、启动项、应用管理、网络诊断、安全基线、快照与回滚、救援修复 |

- **能力按平台暴露**：Linux 下只暴露有真实采集路径的工具（所有 `vela_linux_*` + 系统 / 进程 / 监控 / 审计类）；Windows 专属工具在 Linux 调用返回 `unsupported_platform`，**绝不返回模拟数据**。
- **运行环境自动识别**：不预设"一定是沙箱"——通过 cgroup / 挂载 / 进程证据链判断容器、物理机或虚拟机，界面与报告如实呈现。
- **真实优先**：前端默认停在引导页，演示数据必须用户显式点击"载入示例数据"才展示，且全程带 `example` 标记。

## 特性

- **零运行时依赖**：不装 `node_modules`，一个 `node` 就能跑。
- **双形态**：`agent.cjs` 常驻服务（Web 控制台 + REST + MCP）；`vela-linux.cjs` 一次性 CLI。
- **分级安全模型**：令牌分 `read` / `operate` / `admin` 三级，路径与操作裁决 fail-closed，清理默认 dry-run。
- **结构化输出**：CLI 支持 `--json`，MCP 失败统一 `{ ok:false, code, error }`，便于脚本与 Agent 消费。
- **错误契约**：WMI/CIM 查询遇睡眠/锁屏导致的 RPC 瞬时错误自动重试 1 次；瞬时失败归类 `wmi_transient` 并给出重试引导。

## 快速开始

### 1. 启动 Agent + Web 控制台

```bash
node agent.cjs --port 17890 --no-open --token vela-admin-$(date +%s) --web-root ./webroot
```

- 浏览器打开 `http://127.0.0.1:17890`，粘贴令牌完成配对。
- MCP 端点：`POST http://127.0.0.1:17890/mcp`。
- 远程访问用 `--allow-remote`（配合反向代理与鉴权），默认只监听 `127.0.0.1`。

### 2. CLI（Linux）

```bash
node vela-linux.cjs info                          # 系统真实概况
node vela-linux.cjs sandbox                       # 运行环境全景 + 瓶颈归因
node vela-linux.cjs diagnose                      # 提速维度 + 空间回收维度（可清产物构成）
node vela-linux.cjs scan /data/project --hidden   # 扫描目录：数量/体积/分布 + 可再生性三级
node vela-linux.cjs artifacts /data/project       # 产物识别：内容寻址/旧版归档/版本保留/caution 细分
node vela-linux.cjs summary /data/project --json  # CI 汇总：系统缓存 + 产物释放分项（写 summary.json）
node vela-linux.cjs policy clean-dirs /data/project --rule   # 安全裁决
node vela-linux.cjs clean /data/project --dir-pattern auto   # 内置目录模式预览（含疑似目录提示）
node vela-linux.cjs clean /data/project --content-addressed --keep-samples 1  # 内容寻址抽样清预览
node vela-linux.cjs clean /data/project --version-retention --apply          # 清陈旧语义化版本包
node vela-linux.cjs caches                        # 缓存占用（可清理量 / 受保护量分列）
node vela-linux.cjs clean-cache tmp --older 7      # /tmp 专用通道预览（加 --apply 真删）
node vela-linux.cjs procs --top 20                # 进程占用排行
node vela-linux.cjs memopt                        # 释放页缓存（需 root）
```

### 产物识别与目录级清理（Linux）

针对「逐帧渲染中间产物占 9G、依赖才 19M」这类真实场景，Vela 不只按扩展名清文件，还能识别整目录中间产物：

1. **目录级模式**：`frames_*` / `*cache*` / `clips` / `render_*` / `tmp_*` / `segments_*` / `segs*` / `stat_*` / `*_check` / `compile-cache` / `publish/tmp`，也可自定义 glob（`--dir-pattern`）或 `auto`（内置模式）。`auto` 预览会列出「疑似中间目录但未被命中」的候选，供显式指定。
2. **产物↔成片配对**：`frames_scene01` 若已有对应 `scene01.mp4`，判定为可再生，可加 `--require-paired` 只删这类目录。
3. **受保护白名单**：源码（`entry*.js` / `scene*.json` / `compose*.py` 等）、交付成片、`.codebuddy`、凭据（`*.pem` 等）强制排除；目录内混入受保护对象时**拒绝整目录删除**。
4. **同目录多版本聚类**：标出「定稿 vs 中间迭代」（如 `final_silent_smooth.mp4` vs `silent_v1/v2.mp4`），仅给建议不自动删。
5. **跨目录字节级重复成片**：按 `(size, sha256)` 找出跨目录完全一致的成片副本，标出权威副本与可去重空间；因副本常带语义化交付命名，**只给建议、绝不自动删**。
6. **内容寻址缓存（v1.4.0）**：识别 hex 两级子目录 + 同名 `<指纹>.mp4` / `<指纹>.json` 配对，判定「指纹自描述、命中即等价、可重建」，提供 `--content-addressed --keep-samples N` 保留样本策略（默认保留 1 个样本，mp4 与 json 成对保留）。
7. **ZIP 内嵌旧版发版包探测（v1.4.0）**：零依赖只读解析 EOCD / Central Directory，识别归档内嵌的旧版发版包与随附文档，给出「提取说明文档留档后可删」的建议动作，不再笼统归入「未分类文件」。
8. **语义化版本包保留策略 + 外部真源（v1.4.0）**：识别 `<name>-X.Y.Z.tar.gz|.tgz|.zip` 版本族，内建 `keepLatest=N` 与 `protectCurrent`；自动读取项目 `versioning.json#downloadPolicy.retention`，或通过 `--policy-cmd` 显式注入项目确定性判定（输出 JSON），fail-closed 安全裁决仍由 Vela 把关。
9. **caution 细分与建议动作（v1.4.0）**：按「内嵌旧版包的归档 / 混装归档 / 普通归档 / 未配对中间目录 / 真未知」细分，收窄人工确认面。
10. **可再生性三级 + 受保护细分**：`scan` / `artifacts` 给出「可安全清 / 需谨慎 / 绝不能动」三级及每级可省空间；「绝不能动」内再拆「唯一作品」与「跨目录重复副本」，把安全与可优化两个维度分开。
11. **缓存口径一致**：`caches` 将「可清理量 / 受保护量」分列并给出受保护原因；`clean-cache tmp --older 7` 走专用白名单通道，自动排除活跃进程 fd、socket、符号链接、最近 24h 日志与未到阈值的新文件，与扫描口径一致。
12. **瓶颈归因双维度（v1.4.0）**：`diagnose` 显式区分「提速维度」与「空间回收维度」；即便资源宽裕（`cleaning_wont_help`），仍单列 `reclaimableArtifactsMB` 与构成（内容寻址缓存 / 陈旧版本包 / 其他可清产物 / 系统缓存），避免被误读为「无需清理」。
13. **CI 汇总（v1.4.0）**：`summary <dir> --json` 同时输出 `caches.cleanableMB` 与 `artifacts.*` 释放分项，供 CI `summary.json` 直接采集，无需外部脚本补记。

删除后自动清理残留空目录；所有清理默认 dry-run，显式 `--apply` 才真删。

### 常用参数与环境变量

| 参数 / 变量 | 默认 | 说明 |
|---|---|---|
| `--port` / `VELA_PORT` | `17890` | 监听端口，占用时自动顺延 |
| `--host` | `127.0.0.1` | 监听地址；`--allow-remote` 等价于 `0.0.0.0` |
| `--token` / `VELA_TOKEN` | 首次运行随机生成 | 管理令牌，落盘在数据目录 `agent.token` |
| `--data-dir` / `VELA_DATA` | Linux `~/.vela`；Windows `%USERPROFILE%\.vela` | 日志、备份、下载、报告、审计的根目录 |
| `--web-root` | 自动探测 `webroot/` | 前端静态目录 |
| `--mock` / `VELA_MOCK=1` | 关闭 | 强制进入预览模式（非目标平台会自动进入） |
| `--no-mock` | 关闭 | 强制关闭模拟模式（联调真实鉴权与 MCP 路径） |
| `--cors-origin` / `VELA_CORS` | 空 | 允许的跨域来源，逗号分隔 |
| `VELA_REPO` | `x2it/vela` | 版本检查的 GitHub 仓库；需该仓库发布 Release 才能检查到新版本 |

## 安全模型

### 令牌分级

| scope | 令牌形态 | 可调用能力 |
|---|---|---|
| `read` | `vela-read-*` | 只读工具（扫描、监控、环境、安全裁决） |
| `operate` | `vela-operate-*` | 只读 + 可逆写（缓存与产物清理） |
| `admin` | 主令牌 | 全部能力，危险操作仍需人工审批 |

### 操作分级

- **T0 只读**：扫描 / 监控 / 环境 / 安全裁决，直接调用。
- **T1 可逆写**：清理缓存与构建产物，默认 dry-run，需 `operate` 令牌。
- **T2 危险**：系统级操作（驱动删除、启动项禁用、救援修复），生成提案，人工审批后执行。

### 路径裁决（Linux，fail-closed）

| 路径类别 | 示例 | read | clean-cache | clean-rule | clean-dirs |
|---|---|---|---|---|---|
| system | `/etc` `/usr` `/bin` | 允许 | 拒绝 | 拒绝 | 拒绝 |
| runtime | `/proc` `/sys` `/dev` | 拒绝 | 拒绝 | 拒绝 | 拒绝 |
| user-home | `/root` 根 | 允许 | 拒绝 | 拒绝 | 拒绝 |
| cache | `~/.cache` `/tmp` | 允许 | 允许 | 允许 | 允许（需模式） |
| project | `/data/build` | 允许 | 拒绝 | 允许（需规则） | 允许（需模式） |

文件级清理必须提供 `--ext` / `--older` / `--minMB` 至少一项，整目录清理必须提供 `--dir-pattern`；系统路径、运行时、主目录根、含 `.codebuddy`/`.git`/`.ssh` 等受保护段一律拒绝；源码、交付成片、凭据强制排除，目录内混入受保护对象时禁止整目录删除；符号链接经 `realpath` 解析后按真实目标裁决；清理默认 dry-run，显式 `--apply` 才真删。

## 为什么 cgroup 比 `free` 重要

容器内 `free -h` 显示的是宿主机内存（例如 123 GB），而 `sandbox` 读的 cgroup 配额才是真实上限（例如 8 GB）。按 `free` 做容量判断会误以为资源充足，进而把机器压垮。工具只给证据链，不做猜测。

## MCP 工具

Linux 下仅暴露有真实采集路径的子集，其余 Windows 专属工具调用返回 `unsupported_platform`。

- **Linux 专属（12）**：`vela_linux_scan`、`vela_linux_artifacts`、`vela_linux_summary`、`vela_linux_diagnose`、`vela_linux_top_files`、`vela_linux_dir_sizes`、`vela_linux_caches`、`vela_linux_processes`、`vela_linux_sandbox`、`vela_linux_policy`、`vela_linux_clean_cache`、`vela_linux_clean`。
- **通用 / 平台能力**：`vela_system_info`、`vela_system_health`、`vela_top_processes`、`vela_tasks_list`、`vela_monitor_snapshot`、`vela_snapshots_list`、`vela_rollback`、`vela_audit_recent`，以及 Windows 侧的驱动 / 应用 / 网络 / 安全 / 启动项 / 优化 / 清理 / 救援等工具。

## 版本检查（GitHub Releases）

前端顶栏自动检查最新版本：读取 `GET /api/version/check`，对比本地版本与 GitHub Releases 最新 tag。

- 版本源默认 `x2it/vela`，可用环境变量 `VELA_REPO` 覆盖。
- 未配置、网络失败或仓库无 Release 时静默降级，不影响任何功能。
- 检查到新版本仅在界面提示并给出发布说明链接，**不会自动下载或修改本机文件**。
- 发布新版本：推送 `v*` 标签（`git tag v1.4.0 && git push origin v1.4.0`），`.github/workflows/release.yml` 自动构建并发布 Release。

## 目录结构

```
vela/
├── agent/                  # 本地 Agent（Node + TypeScript，零运行时依赖）
│   └── src/
│       ├── core/           # HTTP/SSE 服务、鉴权、PowerShell 执行器、任务队列、快照、审计、MCP
│       ├── modules/        # system / linux / linux-policy / linux-sandbox / optimize / cleaner /
│       │                   # maintenance / driver / software / hardware / monitor / startup /
│       │                   # rescue / security / net / version
│       ├── data/           # 优化项注册表
│       └── main.ts         # REST 路由 + MCP 工具注册
├── web/                    # 浏览器控制台（React + Vite + Tailwind）
│   └── src/
│       ├── components/     # 侧边栏、顶栏、任务中心、连接引导、通用 UI、版本徽标
│       ├── pages/          # 概览 / Linux 系统 / 优化 / 清理 / 驱动 / 软件 / 救援 / 硬件 / 监控 / 启动 / 设置
│       └── lib/            # API 客户端（HTTP + SSE）、hooks
├── build/                  # 打包脚本、发布前敏感扫描、安装脚本
│   └── preflight-publish.mjs  # 发布前自动拦截含内部路径 / 会话ID / 令牌的页面
├── .github/workflows/      # Release 自动发布
├── docs/                   # 使用手册、部署、优化项清单
└── LICENSE                 # MIT
```

## 开发

```bash
pnpm i
pnpm dev        # 同时启动 Agent(mock 模式, :17890) 与前端(:5173)
pnpm build      # 构建前端 + Agent bundle
pnpm dist       # 组装发布目录
pnpm typecheck  # 全量类型检查
```

发布到公开站点前，**必须先跑敏感扫描**：

```bash
node build/preflight-publish.mjs web/dist
```

检测到会话 ID / 内部路径 / 分享码 / 令牌 / 调试清单会直接拦截，避免内部信息泄露。

## 已知限制

- **Windows 依赖 PowerShell 5.1**：精简系统或执行策略受限时部分采集会失败。
- **提权要求**：Linux 的 `memopt`、部分系统级清理需 root；Windows 的驱动清理、启动项禁用等需管理员权限。
- **CLI 仅限 Linux**：`vela-linux.cjs` 的命令与路径语义基于 Linux，Windows 请走 Agent/Web/MCP。
- **不是面向公网的服务**：默认只监听 `127.0.0.1`，请按「本机/内网运维工具」定位使用；确需远程访问时用 `--allow-remote` 并配合反向代理与鉴权。

## 许可

[MIT](LICENSE) © 2026 知行工作室 · [w3b.pub](https://w3b.pub)
