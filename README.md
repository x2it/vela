# Vela · Linux / Windows 运维工具

零运行时依赖（只需 Node.js 18+），Linux 与 Windows 上都能真实管理系统：扫描与清理海量文件、看进程与网络、
查安全基线、管启动项与应用。**数据全部来自系统真实读取——Linux 走 `/proc`、`/sys` 与文件系统，
Windows 走 PowerShell/CIM、注册表与 Win32 API，不含模拟数据。**

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-%E2%89%A518-339933">
  <img alt="Dependencies" src="https://img.shields.io/badge/runtime%20deps-0-brightgreen">
  <img alt="Platforms" src="https://img.shields.io/badge/platform-Linux%20%7C%20Windows-4a90d9">
</p>

## 平台支持

| 平台 | 访问方式 | 数据来源 | 能力侧重 |
|---|---|---|---|
| **Linux** | `agent.cjs` + `webroot/`；`vela-linux.cjs`（CLI） | `/proc`、`/sys`、cgroup、文件系统 | 沙箱与 cgroup 限额、inode、挂载、海量文件扫描与缓存清理、进程排行 |
| **Windows** | `agent.cjs` + `webroot/` | PowerShell / `Get-CimInstance`、注册表、Win32 API、`icacls` | 系统与硬件信息、驱动清单与清理、启动项、应用管理、网络诊断、安全基线、快照与回滚、救援修复 |

- **39 个 MCP 工具**：9 个 Linux 专属（`vela_linux_*`）+ 30 个通用/平台能力（系统、进程、网络、安全、启动项、优化、驱动、应用、清理、快照、巡检、救援）。
- `vela-linux.cjs` 是**面向 Linux 的 CLI**（命令与路径语义基于 Linux）；Windows 下请用 `agent.cjs` 起的 Web 控制台 / REST / MCP。
- 在目标平台之外运行时自动进入 `--mock` 预览模式：界面可用，但不是真实数据，也不会改动系统。

## 特性

- **零依赖**：不装 `node_modules`，一个 `node` 就能跑。
- **双形态**：`agent.cjs` 常驻服务（Web 控制台 + REST + MCP）；`vela-linux.cjs` 一次性 CLI。
- **真实数据**：Linux 容器内存看 cgroup 配额而非宿主机 `free`；Windows 的容量、驱动、启动项均取自 CIM/注册表实测结果。
- **分级安全模型**：令牌分 `read` / `operate` / `admin` 三级，路径与操作裁决 fail-closed，清理默认 dry-run。
- **结构化输出**：CLI 支持 `--json`，MCP 返回结构化结果，便于脚本与 Agent 消费。

## 快速开始

### 1. 启动 Agent + Web 控制台（Linux / Windows 通用）

```bash
node agent.cjs --port 17890 --no-open --token vela-admin-$(date +%s) --web-root ./webroot
```

- 浏览器打开 `http://127.0.0.1:17890`，粘贴令牌完成配对。
- 左侧「LINUX 原生」等页按当前平台显示可用模块（Windows 下不显示仅 Linux 的沙箱视图）。
- MCP 端点：`POST http://127.0.0.1:17890/mcp`。

### 2. CLI（Linux）

```bash
node vela-linux.cjs info                          # 系统真实概况
node vela-linux.cjs sandbox                       # 沙箱全景：容器检测 / cgroup 限额 / inode / 挂载
node vela-linux.cjs scan /data/project --hidden   # 扫描目录，定位占用几万文件的元凶
node vela-linux.cjs policy clean-rule /etc        # 安全裁决：这个操作能不能干
node vela-linux.cjs clean /data/build --ext .log --older 7          # 清理预览（默认不删）
node vela-linux.cjs clean /data/build --ext .log --older 7 --apply  # 确认后真删
node vela-linux.cjs caches                        # 缓存占用扫描
node vela-linux.cjs clean-cache pip --apply       # 清理指定缓存
node vela-linux.cjs procs --top 20                # 进程占用排行
node vela-linux.cjs memopt                        # 释放页缓存（需 root）
```

### 常用参数与环境变量

| 参数 / 变量 | 默认 | 说明 |
|---|---|---|
| `--port` / `VELA_PORT` | `17890` | 监听端口，占用时自动顺延 |
| `--host` | `127.0.0.1` | 监听地址；`--allow-remote` 等价于 `0.0.0.0` |
| `--token` / `VELA_TOKEN` | 首次运行随机生成 | 管理令牌，落盘在数据目录 `agent.token` |
| `--data-dir` / `VELA_DATA` | Linux `~/.vela`；Windows `%USERPROFILE%\.vela` | 日志、备份、下载、报告、审计的根目录 |
| `--web-root` | 自动探测 `webroot/` | 前端静态目录 |
| `--mock` / `VELA_MOCK=1` | 关闭 | 强制进入预览模式（非目标平台会自动进入） |
| `--cors-origin` / `VELA_CORS` | 空 | 允许的跨域来源，逗号分隔 |

## 安全模型

### 令牌分级

| scope | 令牌形态 | 可调用能力 |
|---|---|---|
| `read` | `vela-read-*` | 只读工具（扫描、监控、沙箱、安全裁决） |
| `operate` | `vela-operate-*` | 只读 + 可逆写（缓存与产物清理） |
| `admin` | 主令牌 | 全部能力，危险操作仍需人工审批 |

### 操作分级

- **T0 只读**：扫描 / 监控 / 沙箱 / 安全裁决，直接调用。
- **T1 可逆写**：清理缓存与构建产物，默认 dry-run，需 `operate` 令牌。
- **T2 危险**：系统级操作（驱动删除、启动项禁用、救援修复），生成提案，人工审批后执行。

### 路径裁决（Linux，fail-closed）

| 路径类别 | 示例 | read | clean-cache | clean-rule |
|---|---|---|---|---|
| system | `/etc` `/usr` `/bin` | 允许 | 拒绝 | 拒绝 |
| runtime | `/proc` `/sys` `/dev` | 拒绝 | 拒绝 | 拒绝 |
| user-home | `/root` 根 | 允许 | 拒绝 | 拒绝 |
| cache | `~/.cache` `/tmp` | 允许 | 允许 | 允许 |
| project | `/data/build` | 允许 | 拒绝 | 允许（必须带规则） |

按规则清理必须提供 `--ext` / `--older` / `--minMB` 至少一项；系统路径、运行时、主目录根一律拒绝；
符号链接经 `realpath` 解析后按真实目标裁决；清理默认 dry-run，显式 `--apply` 才真删。
Windows 侧的提权类操作依赖管理员权限，文件 ACL 相关操作用 `icacls` 落地。

## 为什么 cgroup 比 `free` 重要

容器内 `free -h` 显示的是宿主机内存（例如 123 GB），而 `sandbox` 读的 cgroup 配额才是真实上限（例如 8 GB）。
按 `free` 做容量判断会误以为资源充足，进而把机器压垮。工具只给证据链，不做猜测。

## MCP 工具清单（39 个）

**Linux 专属（9）**：`vela_linux_scan`、`vela_linux_top_files`、`vela_linux_dir_sizes`、`vela_linux_caches`、
`vela_linux_processes`、`vela_linux_sandbox`、`vela_linux_policy`、`vela_linux_clean_cache`、`vela_linux_clean`。

**通用与平台能力（30）**：`vela_system_info`、`vela_system_health`、`vela_hardware_info`、`vela_top_processes`、
`vela_tasks_list`、`vela_monitor_snapshot`、`vela_net_overview`、`vela_net_scan`、`vela_net_services`、
`vela_net_diag`、`vela_security_audit`、`vela_security_baseline`、`vela_security_attack_surface`、
`vela_startup_list`、`vela_startup_disable`、`vela_optimize_scan`、`vela_optimize_fix`、`vela_drivers_list`、
`vela_driver_cleanup`、`vela_driver_delete`、`vela_apps_list`、`vela_apps_install`、`vela_clean_targets`、
`vela_clean_run`、`vela_snapshots_list`、`vela_rollback`、`vela_audit_recent`、`vela_maintenance`、
`vela_rescue_bootfix`、`vela_rescue_usb`。

## 目录结构

```
.
├── agent.cjs                   # 常驻 Agent：REST + MCP + 静态服务（Linux / Windows）
├── vela-linux.cjs              # Linux CLI 入口
├── webroot/                    # Web 控制台静态资源
│   ├── index.html
│   ├── assets/                 # 前端构建产物（js/css）
│   └── downloads/              # 源码归档下载页
├── package.json
├── LICENSE
└── README.md
```

## 已知限制

- **Windows 依赖 PowerShell 5.1**：Agent 会探测 `System32\WindowsPowerShell\v1.0\powershell.exe`；精简系统或执行策略受限时部分采集会失败。
- **提权要求**：Linux 的 `memopt`、部分系统级清理需 root；Windows 的驱动清理、启动项禁用、部分维护操作需管理员权限。
- **CLI 仅限 Linux**：`vela-linux.cjs` 的命令与路径语义基于 Linux，Windows 请走 Agent/Web/MCP。
- **本仓库提供的是可运行产物**：`agent.cjs`、`vela-linux.cjs` 与 `webroot/assets/*` 为打包后的产物（便于直接部署），未包含 TypeScript 源码工程。若需要可维护的源码树（`agent/src`、`web/`），请另行索取。
- **不是面向公网的服务**：默认只监听 `127.0.0.1`，请按「本机/内网运维工具」定位使用；确需远程访问时用 `--allow-remote` 并配合反向代理与鉴权。

## 许可

[MIT](LICENSE) © 2026 知行工作室 · [w3b.pub](https://w3b.pub)