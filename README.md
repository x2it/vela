# Vela · Linux 原生运维工具

零运行时依赖（只需 Node.js 18+），把压缩包拷到任意 Linux 机器即可真实管理系统、扫描与清理海量文件。
**所有数据来自 `/proc`、`/sys` 与文件系统的真实读取，不含模拟数据。**

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-%E2%89%A518-339933">
  <img alt="Dependencies" src="https://img.shields.io/badge/runtime%20deps-0-brightgreen">
</p>

## 特性

- **零依赖**：不装 `node_modules`，一个 `node` 就能跑 CLI 或 Agent。
- **双形态**：`vela-linux.cjs` 是命令行工具；`agent.cjs` + `webroot/` 起常驻服务，带 Web 控制台与 MCP 接口。
- **真实数据**：容器内存看 cgroup 配额而不是宿主机 `free`，磁盘、inode、挂载、进程均直接读取内核视图。
- **分级安全模型**：令牌分 `read` / `operate` / `admin` 三级，路径裁决 fail-closed，清理默认 dry-run。
- **结构化输出**：所有 CLI 命令支持 `--json`，便于脚本与 Agent 消费。

## 快速开始

### 1. CLI（一次性执行）

```bash
# 系统真实概况
node vela-linux.cjs info

# 沙箱全景：容器检测 / cgroup 限额 / inode / 挂载
node vela-linux.cjs sandbox

# 扫描目录，定位占用几万文件的元凶（--hidden 含 .pnpm/.git）
node vela-linux.cjs scan /data/project --hidden

# 安全裁决：这个操作在这条路径上能不能干
node vela-linux.cjs policy clean-rule /etc

# 清理预览（默认不删）
node vela-linux.cjs clean /data/build --ext .log --older 7

# 确认后真删
node vela-linux.cjs clean /data/build --ext .log --older 7 --apply

# 缓存占用与清理、进程排行、页缓存释放
node vela-linux.cjs caches
node vela-linux.cjs clean-cache pip --apply
node vela-linux.cjs procs --top 20
node vela-linux.cjs memopt            # 需 root
```

### 2. Agent + Web 控制台 + MCP

```bash
node agent.cjs --port 17890 --no-open --token vela-admin-$(date +%s) --web-root ./webroot
```

- 浏览器打开 `http://127.0.0.1:17890`，粘贴令牌完成配对。
- 左侧「LINUX 原生 → Linux 沙箱」页做可视化管理（仅 Linux 平台显示）。
- MCP 端点：`POST http://127.0.0.1:17890/mcp`。

### 常用参数与环境变量

| 参数 / 变量 | 默认 | 说明 |
|---|---|---|
| `--port` / `VELA_PORT` | `17890` | 监听端口，占用时自动顺延 +1 |
| `--host` | `127.0.0.1` | 监听地址；`--allow-remote` 等价于 `0.0.0.0` |
| `--token` / `VELA_TOKEN` | 首次运行随机生成 | 管理令牌，落盘在数据目录 `agent.token` |
| `--data-dir` / `VELA_DATA` | `~/.vela` | 数据根目录（日志、备份、下载、报告、审计） |
| `--web-root` | 自动探测 `webroot/` | 前端静态目录 |
| `--mock` / `VELA_MOCK=1` | 关闭 | 非 Linux 平台会强制进入 mock 模式 |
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
- **T2 危险**：系统级操作，生成提案，由人工审批后执行。

### 路径裁决（fail-closed）

| 路径类别 | 示例 | read | clean-cache | clean-rule |
|---|---|---|---|---|
| system | `/etc` `/usr` `/bin` | 允许 | 拒绝 | 拒绝 |
| runtime | `/proc` `/sys` `/dev` | 拒绝 | 拒绝 | 拒绝 |
| user-home | `/root` 根 | 允许 | 拒绝 | 拒绝 |
| cache | `~/.cache` `/tmp` | 允许 | 允许 | 允许 |
| project | `/data/build` | 允许 | 拒绝 | 允许（必须带规则） |

关键约束：按规则清理必须提供 `--ext` / `--older` / `--minMB` 至少一项；系统路径、运行时、主目录根一律拒绝；符号链接逃逸经 `realpath` 解析后按真实目标裁决；清理默认 dry-run，显式 `--apply` 才真删。

## 为什么 cgroup 比 `free` 重要

容器内 `free -h` 显示的是宿主机内存（例如 123 GB），而 `sandbox` 读的 cgroup 配额才是真实上限（例如 8 GB）。按 `free` 做容量判断会误以为资源充足，进而把机器压垮。工具只给证据链，不做猜测。

## MCP 工具清单

`vela_linux_scan`、`vela_linux_top_files`、`vela_linux_dir_sizes`、`vela_linux_caches`、`vela_linux_processes`、`vela_linux_sandbox`、`vela_linux_policy`、`vela_linux_clean_cache`、`vela_linux_clean` —— 共 9 个。

## 目录结构

```
.
├── vela-linux.cjs              # CLI 入口（可执行）
├── agent.cjs                   # 常驻 Agent：REST + MCP + 静态服务
├── webroot/                    # Web 控制台静态资源
│   ├── index.html
│   ├── assets/                 # 前端构建产物（js/css）
│   └── downloads/              # 源码归档下载页
├── package.json
├── LICENSE
└── README.md
```

## 已知限制

- **仅支持 Linux**：非 Linux 平台自动进入 mock 模式，只用于界面预览，不会真正改动系统。
- **需要 root 的能力**：`memopt`、部分系统级清理与维护操作需要 root；普通用户可用只读与缓存清理。
- **本仓库提供的是可运行产物**：`agent.cjs`、`vela-linux.cjs` 与 `webroot/assets/*` 为打包后的产物（便于直接部署），未包含 TypeScript 源码工程。若需要可维护的源码树（`agent/src`、`web/`），请另行索取。
- **不是面向公网的服务**：默认只监听 `127.0.0.1`，请按「本机/内网运维工具」定位使用；确需远程访问时用 `--allow-remote` 并配合反向代理与鉴权。

## 许可

[MIT](LICENSE) © 2026 知行工作室 · [w3b.pub](https://w3b.pub)