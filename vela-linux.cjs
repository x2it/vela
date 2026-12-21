"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// agent/src/vela-linux-cli.ts
var import_node_fs4 = __toESM(require("node:fs"));
var import_node_path4 = __toESM(require("node:path"));
var import_node_os4 = __toESM(require("node:os"));

// agent/src/modules/linux.ts
var import_node_fs = __toESM(require("node:fs"));
var import_node_path = __toESM(require("node:path"));
var import_node_os = __toESM(require("node:os"));
var import_node_child_process = require("node:child_process");
function cmd(prog, args, timeoutMs = 6e3) {
  return new Promise((resolve) => {
    let child;
    try {
      child = (0, import_node_child_process.spawn)(prog, args, { stdio: ["ignore", "pipe", "pipe"] });
    } catch {
      resolve("");
      return;
    }
    let out2 = "";
    let err = "";
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(t);
      resolve(out2 || err);
    };
    const t = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
      }
    }, timeoutMs);
    child.stdout?.on("data", (b) => {
      out2 += b.toString("utf8");
    });
    child.stderr?.on("data", (b) => {
      err += b.toString("utf8");
    });
    child.on("error", finish);
    child.on("close", finish);
  });
}
function readText(p) {
  try {
    return import_node_fs.default.readFileSync(p, "utf8");
  } catch {
    return "";
  }
}
function num(s, fallback = 0) {
  const n = Number(s);
  return Number.isFinite(n) ? n : fallback;
}
function osRelease() {
  const text = readText("/etc/os-release");
  const get = (k) => {
    const m = text.match(new RegExp("^" + k + '="?([^"\\n]*)"?', "m"));
    return m ? m[1] : "";
  };
  return { name: get("PRETTY_NAME") || "Linux", version: get("VERSION_ID"), id: get("ID") };
}
function cpuInfo() {
  const text = readText("/proc/cpuinfo");
  const m = text.match(/model name\s*:\s*(.+)/);
  return { model: (m ? m[1] : "").trim() || import_node_os.default.cpus()[0]?.model || "Unknown CPU", logical: import_node_os.default.cpus().length || 1 };
}
async function getSystemInfoLinux() {
  const rel = osRelease();
  const cpu = cpuInfo();
  const totalMem = import_node_os.default.totalmem();
  const uptimeH = Math.round(import_node_os.default.uptime() / 36) / 100;
  const disks = [];
  const dfOut = await cmd("df", ["-kP"]);
  const rows = [];
  for (const line of dfOut.split("\n").slice(1)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 6) continue;
    const [fsName, sizeKB, , availKB, , mount] = parts;
    if (/^(tmpfs|devtmpfs|shm|squashfs|ramfs)$/.test(fsName)) continue;
    if (!/^\/[\w.\-/]*$/.test(mount)) continue;
    try {
      if (!import_node_fs.default.statSync(mount).isDirectory()) continue;
    } catch {
      continue;
    }
    rows.push({
      mount,
      fs: fsName,
      total: Math.round(num(sizeKB) / 1048576 * 10) / 10,
      free: Math.round(num(availKB) / 1048576 * 10) / 10
    });
  }
  const byFs = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const prev = byFs.get(r.fs);
    if (!prev || r.mount.length < prev.mount.length) byFs.set(r.fs, r);
  }
  for (const r of byFs.values()) {
    disks.push({ letter: r.mount, label: r.mount === "/" ? "\u7CFB\u7EDF\u76D8" : r.mount, totalGB: r.total, freeGB: r.free, fs: r.fs });
  }
  disks.sort((a, b) => a.letter.length - b.letter.length);
  const netAdapters = [];
  for (const [name, addrs] of Object.entries(import_node_os.default.networkInterfaces())) {
    const ipv4 = (addrs || []).filter((a) => a.family === "IPv4").map((a) => a.address);
    netAdapters.push({ name, mac: (addrs || []).find((a) => a.mac && a.mac !== "00:00:00:00:00:00")?.mac || "", speedMbps: 0, ip: ipv4 });
  }
  const isRoot = typeof process.getuid === "function" && process.getuid() === 0;
  return {
    host: import_node_os.default.hostname(),
    user: import_node_os.default.userInfo().username,
    osName: rel.name,
    osVersion: rel.version,
    build: rel.id,
    arch: import_node_os.default.arch() === "x64" ? "64-bit" : import_node_os.default.arch(),
    installDate: "",
    lastBoot: new Date(Date.now() - import_node_os.default.uptime() * 1e3).toISOString().slice(0, 16).replace("T", " "),
    uptimeHours: uptimeH,
    activated: true,
    activationChannel: "Linux (\u65E0\u9700\u6FC0\u6D3B)",
    cpu: cpu.model,
    cpuCores: cpu.logical,
    cpuThreads: cpu.logical,
    memoryGB: Math.round(totalMem / 1073741824 * 10) / 10,
    gpu: [],
    disks,
    netAdapters,
    secureBoot: false,
    tpm: false,
    bitlocker: false,
    powerPlan: "default",
    rebootRequired: import_node_fs.default.existsSync("/var/run/reboot-required"),
    isAdmin: isRoot,
    edition: rel.id,
    failed: [],
    failures: {}
  };
}
async function getHealthLinux() {
  const load = import_node_os.default.loadavg()[0];
  const cores = import_node_os.default.cpus().length || 1;
  const cpuLoad = Math.min(100, Math.round(load / cores * 100));
  const free = import_node_os.default.freemem();
  const total = import_node_os.default.totalmem();
  const memLoad = Math.round((total - free) / total * 100);
  const dfOut = await cmd("df", ["-kP", "/"]);
  const line = dfOut.split("\n").find((l) => {
    const p = l.trim().split(/\s+/);
    return p.length >= 6 && p[p.length - 1] === "/";
  });
  const parts = line ? line.trim().split(/\s+/) : [];
  const diskTotalGB = Math.round(num(parts[1]) / 1048576 * 10) / 10;
  const diskFreeGB = Math.round(num(parts[3]) / 1048576 * 10) / 10;
  return {
    cpuLoad,
    memLoad,
    diskFreeGB,
    diskTotalGB,
    uptimeHours: Math.round(import_node_os.default.uptime() / 36) / 100,
    pendingReboot: import_node_fs.default.existsSync("/var/run/reboot-required"),
    defenderOn: false,
    updatesPending: null
  };
}
function meminfo() {
  const out2 = {};
  for (const line of readText("/proc/meminfo").split("\n")) {
    const m = line.match(/^([\w()]+):\s+(\d+)/);
    if (m) out2[m[1]] = num(m[2]);
  }
  return out2;
}
async function listProcessesLinux() {
  const out2 = [];
  let entries = [];
  try {
    entries = import_node_fs.default.readdirSync("/proc");
  } catch {
    return out2;
  }
  const hz = 100;
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    const stat = readText(`/proc/${pid}/stat`);
    const rparen = stat.lastIndexOf(")");
    if (rparen < 0) continue;
    const comm = stat.slice(stat.indexOf("(") + 1, rparen);
    const after = stat.slice(rparen + 2).trim().split(/\s+/);
    const utime = num(after[11]), stime = num(after[12]);
    const cpuSecs = Math.round((utime + stime) / hz * 10) / 10;
    const rssPages = num(after[21]);
    const memMB = Math.round(rssPages * 4096 / 1048576);
    let user = "";
    const status = readText(`/proc/${pid}/status`);
    const um = status.match(/^Uid:\s+(\d+)/m);
    if (um) user = um[1];
    let exe = "";
    try {
      exe = import_node_fs.default.readlinkSync(`/proc/${pid}/exe`);
    } catch {
    }
    out2.push({ pid, name: comm, cpu: cpuSecs, memMB, path: exe || void 0, user });
  }
  return out2.sort((a, b) => b.memMB - a.memMB);
}
async function killProcessLinux(pid, force) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return { ok: false, detail: "\u975E\u6CD5 PID" };
  const sig = force ? "SIGKILL" : "SIGTERM";
  try {
    process.kill(pid, sig);
    return { ok: true, detail: `\u5DF2\u5411 ${pid} \u53D1\u9001 ${sig}` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}
async function optimizeMemoryLinux() {
  const mi0 = meminfo();
  const beforeMB = Math.round((mi0["MemTotal"] - mi0["MemAvailable"]) / 1024);
  const isRoot = typeof process.getuid === "function" && process.getuid() === 0;
  let error;
  if (isRoot) {
    await cmd("sync", [], 1e4);
    try {
      import_node_fs.default.writeFileSync("/proc/sys/vm/drop_caches", "3\n");
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  } else {
    error = "\u975E root \u6743\u9650\uFF0C\u65E0\u6CD5\u91CA\u653E\u7CFB\u7EDF\u9875\u7F13\u5B58\uFF08\u5728\u5BB9\u5668/\u666E\u901A\u7528\u6237\u4E0B\u5C5E\u9884\u671F\uFF09";
  }
  const mi1 = meminfo();
  const afterMB = Math.round((mi1["MemTotal"] - mi1["MemAvailable"]) / 1024);
  return { freedMB: Math.max(0, beforeMB - afterMB), processed: 1, beforeMB, afterMB, error };
}
async function getTemperaturesLinux() {
  const out2 = [];
  let zones = [];
  try {
    zones = import_node_fs.default.readdirSync("/sys/class/thermal").filter((z) => z.startsWith("thermal_zone"));
  } catch {
    return out2;
  }
  for (const z of zones) {
    const raw = readText(`/sys/class/thermal/${z}/temp`).trim();
    const type = readText(`/sys/class/thermal/${z}/type`).trim() || z;
    const mC = num(raw);
    if (mC > 0) out2.push({ name: type, celsius: Math.round(mC / 1e3 * 10) / 10 });
  }
  return out2;
}
var VIRTUAL_DIRS = /* @__PURE__ */ new Set(["proc", "sys", "dev", "run", "snap"]);
function scanFilesystem(root, opts = {}) {
  const t0 = Date.now();
  const maxFiles = opts.maxFiles ?? 5e5;
  const maxDepth = opts.maxDepth ?? 20;
  const skip = /* @__PURE__ */ new Set([...opts.skip || [], ...VIRTUAL_DIRS]);
  const stat = { files: 0, dirs: 0, bytes: 0 };
  const topDirs = /* @__PURE__ */ new Map();
  const topExt = /* @__PURE__ */ new Map();
  let truncated = false;
  const stack = [{ dir: root, depth: 0, topKey: "" }];
  while (stack.length) {
    if (opts.signal?.aborted) {
      truncated = true;
      break;
    }
    const frame = stack.pop();
    if (frame.depth > maxDepth) {
      truncated = true;
      continue;
    }
    let entries;
    try {
      entries = import_node_fs.default.readdirSync(frame.dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (stat.files >= maxFiles) {
        truncated = true;
        break;
      }
      const full = import_node_path.default.join(frame.dir, e.name);
      try {
        if (e.isDirectory()) {
          if (skip.has(e.name) || !opts.includeHidden && e.name.startsWith(".")) continue;
          stat.dirs++;
          const key = frame.topKey || full;
          if (!topDirs.has(key)) topDirs.set(key, { files: 0, dirs: 0, bytes: 0 });
          topDirs.get(key).dirs++;
          stack.push({ dir: full, depth: frame.depth + 1, topKey: key });
        } else if (e.isFile()) {
          const st = import_node_fs.default.statSync(full);
          stat.files++;
          stat.bytes += st.size;
          const ext = import_node_path.default.extname(e.name).toLowerCase() || "(\u65E0\u6269\u5C55\u540D)";
          if (!topExt.has(ext)) topExt.set(ext, { files: 0, bytes: 0 });
          const te = topExt.get(ext);
          te.files++;
          te.bytes += st.size;
          if (frame.topKey) {
            const td = topDirs.get(frame.topKey);
            if (td) {
              td.files++;
              td.bytes += st.size;
            }
          }
        }
      } catch {
      }
    }
    opts.onProgress?.(stat.files);
  }
  return {
    root,
    files: stat.files,
    dirs: stat.dirs,
    bytes: stat.bytes,
    truncated,
    durationMs: Date.now() - t0,
    topDirs: [...topDirs.entries()].map(([p, v]) => ({ path: p, ...v })).sort((a, b) => b.files - a.files).slice(0, 30),
    topExt: [...topExt.entries()].map(([ext, v]) => ({ ext, ...v })).sort((a, b) => b.files - a.files).slice(0, 20)
  };
}
function home(p) {
  return p.startsWith("~/") ? import_node_path.default.join(import_node_os.default.homedir(), p.slice(2)) : p;
}
var CACHE_TARGETS = [
  { id: "pip", label: "pip \u4E0B\u8F7D\u7F13\u5B58", dirs: ["~/.cache/pip"], cleanCmd: { prog: "python3", args: ["-m", "pip", "cache", "purge"] } },
  { id: "npm", label: "npm \u7F13\u5B58", dirs: ["~/.npm/_cacache"], cleanCmd: { prog: "npm", args: ["cache", "clean", "--force"] } },
  { id: "pnpm", label: "pnpm \u5B58\u50A8\u7F13\u5B58", dirs: ["~/.pnpm/store"], cleanCmd: { prog: "pnpm", args: ["store", "prune"] } },
  { id: "yarn", label: "Yarn \u7F13\u5B58", dirs: ["~/.cache/yarn", "~/.yarn/cache"], cleanCmd: { prog: "yarn", args: ["cache", "clean"] } },
  { id: "apt", label: "APT \u5305\u7F13\u5B58", dirs: ["/var/cache/apt/archives"], cleanCmd: { prog: "apt-get", args: ["clean"] } },
  { id: "journal", label: "systemd \u65E5\u5FD7", dirs: ["/var/log/journal"], cleanCmd: { prog: "journalctl", args: ["--vacuum-size=50M"] } },
  { id: "tmp", label: "\u4E34\u65F6\u6587\u4EF6\uFF087\u5929\u524D\uFF09", dirs: ["/tmp", "/var/tmp"], removeContents: true },
  { id: "thumbcache", label: "\u7F29\u7565\u56FE\u7F13\u5B58", dirs: ["~/.cache/thumbnails"], removeContents: true },
  { id: "uv", label: "uv \u7F13\u5B58", dirs: ["~/.cache/uv"], cleanCmd: { prog: "uv", args: ["cache", "clean"] } }
];
function targetById(id) {
  return CACHE_TARGETS.find((t) => t.id === id);
}
function scanCacheTarget(id) {
  const t = targetById(id);
  if (!t) return { sizeMB: 0, files: 0, dirs: 0, error: "\u672A\u77E5\u7F13\u5B58\u76EE\u6807" };
  let bytes = 0, files = 0, dirs = 0;
  const walk = (dir, depth) => {
    if (depth > 12) return;
    let entries;
    try {
      entries = import_node_fs.default.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = import_node_path.default.join(dir, e.name);
      try {
        if (e.isDirectory()) {
          dirs++;
          walk(full, depth + 1);
        } else if (e.isFile()) {
          files++;
          bytes += import_node_fs.default.statSync(full).size;
        }
      } catch {
      }
    }
  };
  let any = false;
  for (const d of t.dirs) {
    const p = home(d);
    if (import_node_fs.default.existsSync(p)) {
      any = true;
      walk(p, 0);
    }
  }
  return { sizeMB: Math.round(bytes / 1048576 * 10) / 10, files, dirs, error: any ? void 0 : "\u76EE\u5F55\u4E0D\u5B58\u5728" };
}
function scanAllCaches() {
  return CACHE_TARGETS.map((t) => ({ id: t.id, label: t.label, ...scanCacheTarget(t.id) }));
}
async function cleanCache(id) {
  const t = targetById(id);
  const base = { ok: false, sizeMB: 0, files: 0, dirs: 0, freedMB: 0 };
  if (!t) return { ...base, error: "\u672A\u77E5\u7F13\u5B58\u76EE\u6807" };
  const before = scanCacheTarget(id);
  const paths = t.dirs.map(home);
  for (const p of paths) {
    const resolved = import_node_path.default.resolve(p);
    if (resolved === "/" || resolved === import_node_os.default.homedir()) return { ...base, error: "\u62D2\u7EDD\u6E05\u7406\u5371\u9669\u8DEF\u5F84" };
    if (!(resolved.startsWith(import_node_os.default.homedir() + import_node_path.default.sep) || resolved.startsWith("/var/"))) {
      return { ...base, error: "\u76EE\u6807\u4E0D\u5728\u5141\u8BB8\u7684\u767D\u540D\u5355\u8303\u56F4\u5185" };
    }
  }
  let cmdOut = "";
  if (t.cleanCmd) cmdOut = await cmd(t.cleanCmd.prog, t.cleanCmd.args, 12e4);
  if (t.removeContents) {
    for (const p of paths) {
      if (import_node_fs.default.existsSync(p)) removeDirContents(p, 7 * 864e5);
    }
  }
  const after = scanCacheTarget(id);
  const freedMB = Math.max(0, Math.round((before.sizeMB - after.sizeMB) * 10) / 10);
  return {
    ok: true,
    sizeMB: before.sizeMB,
    files: before.files,
    dirs: before.dirs,
    freedMB,
    error: cmdOut && !after.sizeMB ? void 0 : void 0
  };
}
function removeDirContents(dir, olderThan = 0) {
  let entries;
  try {
    entries = import_node_fs.default.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  const cutoff = olderThan ? Date.now() - olderThan : 0;
  for (const e of entries) {
    const full = import_node_path.default.join(dir, e.name);
    try {
      if (e.isDirectory()) {
        removeDirContents(full, olderThan);
        try {
          import_node_fs.default.rmdirSync(full);
        } catch {
        }
      } else if (e.isFile()) {
        const st = import_node_fs.default.statSync(full);
        if (cutoff && st.mtimeMs > cutoff) continue;
        import_node_fs.default.unlinkSync(full);
      }
    } catch {
    }
  }
}
function scanLargeFilesLinux(root, minMB = 100, top = 200, includeHidden = false) {
  const min = minMB * 1048576;
  const found = [];
  const stack = [root];
  let guard = 0;
  while (stack.length && guard++ < 5e5) {
    const dir = stack.pop();
    let entries;
    try {
      entries = import_node_fs.default.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (VIRTUAL_DIRS.has(e.name) || !includeHidden && e.name.startsWith(".")) continue;
        stack.push(import_node_path.default.join(dir, e.name));
      } else if (e.isFile()) {
        const full = import_node_path.default.join(dir, e.name);
        try {
          const st = import_node_fs.default.statSync(full);
          if (st.size >= min) found.push({ path: full, sizeMB: Math.round(st.size / 1048576 * 10) / 10, mtime: st.mtimeMs });
        } catch {
        }
      }
    }
  }
  return found.sort((a, b) => b.sizeMB - a.sizeMB).slice(0, top);
}
function dirSizesLinux(root, depth = 2, includeHidden = false) {
  const out2 = [];
  const walk = (dir, d) => {
    if (d > depth) return { bytes: 0, files: 0 };
    let bytes = 0, files = 0;
    let entries;
    try {
      entries = import_node_fs.default.readdirSync(dir, { withFileTypes: true });
    } catch {
      return { bytes, files };
    }
    for (const e of entries) {
      const full = import_node_path.default.join(dir, e.name);
      try {
        if (e.isDirectory()) {
          if (VIRTUAL_DIRS.has(e.name) || !includeHidden && e.name.startsWith(".")) continue;
          const sub = walk(full, d + 1);
          bytes += sub.bytes;
          files += sub.files;
          if (d === depth - 1) out2.push({ path: full, sizeMB: Math.round(sub.bytes / 1048576 * 10) / 10, files: sub.files });
        } else if (e.isFile()) {
          bytes += import_node_fs.default.statSync(full).size;
          files++;
        }
      } catch {
      }
    }
    return { bytes, files };
  };
  walk(root, 0);
  return out2.sort((a, b) => b.sizeMB - a.sizeMB).slice(0, 80);
}

// agent/src/modules/linux-sandbox.ts
var import_node_fs2 = __toESM(require("node:fs"));
var import_node_os2 = __toESM(require("node:os"));
var import_node_path2 = __toESM(require("node:path"));
function readText2(p) {
  try {
    return import_node_fs2.default.readFileSync(p, "utf8");
  } catch {
    return "";
  }
}
function num2(s, fallback = 0) {
  const n = Number(s);
  return Number.isFinite(n) ? n : fallback;
}
function detectContainer() {
  const evidence = [];
  let runtime = "none";
  if (import_node_fs2.default.existsSync("/.dockerenv")) {
    evidence.push("/.dockerenv \u5B58\u5728");
    runtime = "docker";
  }
  const cgroup = readText2("/proc/1/cgroup");
  if (/docker/.test(cgroup)) {
    evidence.push("/proc/1/cgroup \u542B docker");
    runtime = runtime === "none" ? "docker" : runtime;
  }
  if (/kubepods|kubernetes/.test(cgroup)) {
    evidence.push("/proc/1/cgroup \u542B kubepods");
    runtime = "kubernetes";
  }
  if (/containerd/.test(cgroup)) {
    evidence.push("/proc/1/cgroup \u542B containerd");
    if (runtime === "none") runtime = "containerd";
  }
  if (/lxc/.test(cgroup)) {
    evidence.push("/proc/1/cgroup \u542B lxc");
    if (runtime === "none") runtime = "lxc";
  }
  const env = process.env;
  if (env.KUBERNETES_SERVICE_HOST) {
    evidence.push("KUBERNETES_SERVICE_HOST \u73AF\u5883\u53D8\u91CF");
    runtime = "kubernetes";
  }
  if (env.container === "docker") {
    evidence.push("container=docker \u73AF\u5883\u53D8\u91CF");
    if (runtime === "none") runtime = "docker";
  }
  let containerId;
  const host = import_node_os2.default.hostname();
  if (/^[0-9a-f]{12}$/i.test(host)) containerId = host;
  return { isContainer: evidence.length > 0, runtime, evidence, containerId };
}
function cgroupLimits() {
  const result = { version: "unknown", source: "" };
  const selfCgroup = readText2("/proc/self/cgroup");
  if (import_node_fs2.default.existsSync("/sys/fs/cgroup/cpu.max")) {
    result.version = "v2";
    result.source = "cgroup v2";
    const cpuMax = readText2("/sys/fs/cgroup/cpu.max").trim();
    result.cpuMax = cpuMax;
    const [quota2, period2] = cpuMax.split(/\s+/);
    if (quota2 && quota2 !== "max" && period2) result.cpuQuota = Math.round(num2(quota2) / num2(period2, 1e5) * 100) / 100;
    const memMax = readText2("/sys/fs/cgroup/memory.max").trim();
    result.memoryMax = memMax;
    if (memMax && memMax !== "max") result.memoryLimitMB = Math.round(num2(memMax) / 1048576);
    const memCur = readText2("/sys/fs/cgroup/memory.current").trim();
    if (memCur) result.memoryUsedMB = Math.round(num2(memCur) / 1048576);
    return result;
  }
  const m = selfCgroup.match(/cpu,cpuacct:\/?(.*)/);
  const sub = m ? m[1].replace(/^\//, "") : "";
  const cpuBase = sub ? import_node_path2.default.join("/sys/fs/cgroup/cpu", sub) : "/sys/fs/cgroup/cpu";
  const quota = num2(readText2(import_node_path2.default.join(cpuBase, "cpu.cfs_quota_us")).trim() || void 0, -1);
  const period = num2(readText2(import_node_path2.default.join(cpuBase, "cpu.cfs_period_us")).trim() || void 0, 1e5);
  if (quota > 0) {
    result.version = "v1";
    result.cpuQuota = Math.round(quota / period * 100) / 100;
  }
  const memBase = sub ? import_node_path2.default.join("/sys/fs/cgroup/memory", sub) : "/sys/fs/cgroup/memory";
  const memLimit = num2(readText2(import_node_path2.default.join(memBase, "memory.limit_in_bytes")).trim() || void 0);
  const memUsage = num2(readText2(import_node_path2.default.join(memBase, "memory.usage_in_bytes")).trim() || void 0);
  if (memLimit > 0 && memLimit < 1e15) result.memoryLimitMB = Math.round(memLimit / 1048576);
  if (memUsage > 0) result.memoryUsedMB = Math.round(memUsage / 1048576);
  if (result.version !== "unknown" || result.memoryLimitMB) {
    result.version = result.version === "unknown" ? "v1" : result.version;
    result.source = "cgroup v1";
  }
  return result;
}
function listMounts() {
  const out2 = [];
  const text = readText2("/proc/self/mountinfo");
  for (const line of text.split("\n")) {
    const parts = line.split(" ");
    if (parts.length < 10) continue;
    const dash = parts.indexOf("-");
    if (dash < 0) continue;
    const mountPoint = parts[4];
    const fstype = parts[dash + 1];
    const source = parts[dash + 2] || "";
    if (["proc", "sysfs", "devtmpfs", "cgroup", "cgroup2", "tmpfs", "mqueue", "hugetlbfs", "debugfs", "securityfs", "pstore", "bpf", "configfs", "autofs"].includes(fstype)) continue;
    out2.push({ source, mountPoint, fstype, options: parts[5] || "" });
  }
  return out2;
}
function inodeUsage() {
  const out2 = [];
  let text = "";
  try {
    const { execFileSync } = require("node:child_process");
    text = execFileSync("df", ["-iP"], { encoding: "utf8", timeout: 6e3 });
  } catch {
    return out2;
  }
  for (const line of text.split("\n").slice(1)) {
    const p = line.trim().split(/\s+/);
    if (p.length < 6) continue;
    const total = num2(p[1]), used = num2(p[2]), free = num2(p[3]);
    const usePct = num2((p[4] || "").replace("%", ""));
    if (total <= 0) continue;
    if (["tmpfs", "devtmpfs", "udev", "overlay"].includes(p[0]) && p[5] !== "/") continue;
    out2.push({ filesystem: p[0], mountPoint: p[5], total, used, free, usePercent: usePct });
  }
  return out2.sort((a, b) => b.usePercent - a.usePercent);
}
function sandboxReport() {
  let openFiles = 0, maxFiles = 0;
  try {
    openFiles = import_node_fs2.default.readdirSync("/proc/self/fd").length;
  } catch {
  }
  const limits = readText2("/proc/self/limits").split("\n").find((l) => l.startsWith("Max open files"));
  if (limits) {
    const p = limits.trim().split(/\s+/);
    maxFiles = num2(p[3]);
  }
  const mem = process.memoryUsage();
  return {
    at: Date.now(),
    container: detectContainer(),
    cgroup: cgroupLimits(),
    mounts: listMounts(),
    inodes: inodeUsage(),
    fd: { openFiles, maxFiles },
    threads: import_node_os2.default.cpus().length,
    nodeHeapMB: Math.round(mem.heapUsed / 1048576 * 10) / 10
  };
}

// agent/src/modules/linux-policy.ts
var import_node_fs3 = __toESM(require("node:fs"));
var import_node_path3 = __toESM(require("node:path"));
var import_node_os3 = __toESM(require("node:os"));
var SYSTEM_ROOTS = ["/etc", "/usr", "/bin", "/sbin", "/boot", "/lib", "/lib64", "/opt", "/proc", "/sys", "/dev", "/run", "/var/lib"];
var RUNTIME_ROOTS = ["/proc", "/sys", "/dev"];
var TEMP_ROOTS = ["/tmp", "/var/tmp", import_node_os3.default.tmpdir()];
var CACHE_ROOTS = [
  import_node_path3.default.join(import_node_os3.default.homedir(), ".cache"),
  import_node_path3.default.join(import_node_os3.default.homedir(), ".npm", "_cacache"),
  import_node_path3.default.join(import_node_os3.default.homedir(), ".pnpm", "store"),
  import_node_path3.default.join(import_node_os3.default.homedir(), ".yarn", "cache"),
  "/var/cache/apt/archives",
  "/var/log/journal"
];
function under(child, parent) {
  const c = import_node_path3.default.resolve(child);
  const p = import_node_path3.default.resolve(parent);
  return c === p || c.startsWith(p + import_node_path3.default.sep);
}
function safeReal(p) {
  try {
    return import_node_fs3.default.realpathSync(p);
  } catch {
    return import_node_path3.default.resolve(p);
  }
}
function classify(rawPath) {
  const p = import_node_path3.default.resolve(rawPath);
  const real = safeReal(p);
  const target = real !== p ? real : p;
  if (RUNTIME_ROOTS.some((r) => under(target, r))) return { class: "runtime", normalized: target };
  if (SYSTEM_ROOTS.some((r) => under(target, r))) return { class: "system", normalized: target };
  if (TEMP_ROOTS.some((r) => under(target, r))) return { class: "temp", normalized: target };
  if (CACHE_ROOTS.some((r) => under(target, r))) return { class: "cache", normalized: target };
  const home2 = import_node_os3.default.homedir();
  if (import_node_path3.default.resolve(target) === import_node_path3.default.resolve(home2)) return { class: "user-home", normalized: target };
  if (under(target, "/var")) return { class: "system", normalized: target };
  if (target === import_node_path3.default.sep) return { class: "system", normalized: target };
  return { class: "project", normalized: target };
}
function decide(op, rawPath, hasRule = false) {
  const { class: cls, normalized } = classify(rawPath);
  const base = { class: cls, normalized };
  if (op === "read") {
    if (cls === "runtime") return { ...base, verdict: "deny", reason: "\u8FD0\u884C\u65F6\u865A\u62DF\u6587\u4EF6\u7CFB\u7EDF\uFF08/proc /sys /dev\uFF09\u4E0D\u53EF\u626B\u63CF\uFF0C\u53EF\u80FD\u65E0\u9650\u9012\u5F52\u6216\u65E0\u610F\u4E49" };
    return { ...base, verdict: "allow", reason: "\u53EA\u8BFB\u626B\u63CF\u4E0D\u4FEE\u6539\u4EFB\u4F55\u6570\u636E" };
  }
  if (op === "clean-cache") {
    if (cls === "cache" || cls === "temp") return { ...base, verdict: "allow", reason: `${cls} \u4E3A\u53EF\u518D\u751F/\u4E34\u65F6\u6570\u636E\uFF0C\u6E05\u7406\u540E\u4E0D\u5F71\u54CD\u7CFB\u7EDF\u6216\u4E2A\u4EBA\u6587\u4EF6` };
    if (cls === "system") return { ...base, verdict: "deny", reason: "\u7CFB\u7EDF\u5173\u952E\u8DEF\u5F84\uFF0C\u7981\u6B62\u6E05\u7406" };
    if (cls === "runtime") return { ...base, verdict: "deny", reason: "\u8FD0\u884C\u65F6\u865A\u62DF\u6587\u4EF6\u7CFB\u7EDF\u7981\u6B62\u6E05\u7406" };
    return { ...base, verdict: "deny", reason: "\u975E\u767D\u540D\u5355\u7F13\u5B58\u76EE\u5F55\uFF0C\u65E0\u6CD5\u901A\u8FC7\u7F13\u5B58\u6E05\u7406\u5220\u9664" };
  }
  if (op === "clean-rule") {
    if (cls === "system" || cls === "runtime") return { ...base, verdict: "deny", reason: "\u7CFB\u7EDF/\u8FD0\u884C\u65F6\u8DEF\u5F84\u7981\u6B62\u6309\u89C4\u5219\u6E05\u7406" };
    if (cls === "user-home") return { ...base, verdict: "deny", reason: "\u7528\u6237\u4E3B\u76EE\u5F55\u6839\u7981\u6B62\u6574\u4F53\u6E05\u7406\uFF0C\u8BF7\u6307\u5B9A\u5177\u4F53\u5B50\u76EE\u5F55" };
    if (!hasRule) return { ...base, verdict: "need-rule", reason: "\u6309\u89C4\u5219\u6E05\u7406\u5FC5\u987B\u81F3\u5C11\u63D0\u4F9B ext / olderDays / minMB \u4E4B\u4E00\uFF0C\u9632\u6B62\u8BEF\u5220\u6574\u4E2A\u76EE\u5F55" };
    if (cls === "cache" || cls === "temp" || cls === "project") return { ...base, verdict: "allow", reason: `${cls} \u76EE\u5F55\uFF0C\u5DF2\u63D0\u4F9B\u8FC7\u6EE4\u89C4\u5219\uFF0C\u5141\u8BB8\u6E05\u7406\u5339\u914D\u6587\u4EF6` };
    return { ...base, verdict: "deny", reason: "\u672A\u77E5\u8DEF\u5F84\u7C7B\u522B\uFF0C\u9ED8\u8BA4\u62D2\u7EDD" };
  }
  if (cls === "system" || cls === "runtime") return { ...base, verdict: "deny", reason: "\u7CFB\u7EDF/\u8FD0\u884C\u65F6\u8DEF\u5F84\u7981\u6B62\u5199\u5165" };
  return { ...base, verdict: "allow", reason: "\u7528\u6237\u533A\u5199\u5165" };
}
function explain(d) {
  const icon = d.verdict === "allow" ? "\u5141\u8BB8" : d.verdict === "need-rule" ? "\u9700\u8865\u5145\u89C4\u5219" : "\u62D2\u7EDD";
  return `[${icon}] ${d.class} \xB7 ${d.normalized} \u2014\u2014 ${d.reason}`;
}

// agent/src/vela-linux-cli.ts
var argv = process.argv.slice(2);
var cmd2 = (argv[0] || "help").toLowerCase();
function arg(name) {
  const i = argv.indexOf("--" + name);
  return i >= 0 ? argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : "true" : void 0;
}
function has(name) {
  return argv.includes("--" + name);
}
function jsonMode() {
  return has("json");
}
function out(v) {
  if (jsonMode()) {
    console.log(JSON.stringify(v, null, 2));
    return;
  }
  console.log(typeof v === "string" ? v : JSON.stringify(v, null, 2));
}
function humanBytes(b) {
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0, n = b;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}
function fail(msg) {
  console.error("\u9519\u8BEF: " + msg);
  process.exit(1);
}
async function main() {
  switch (cmd2) {
    case "help": {
      out(`Vela Linux \u539F\u751F\u8FD0\u7EF4\u5DE5\u5177\uFF08\u96F6\u4F9D\u8D56\uFF09

  info                                   \u7CFB\u7EDF\u771F\u5B9E\u6982\u51B5\uFF08CPU/\u5185\u5B58/\u78C1\u76D8/\u7F51\u7EDC/\u5185\u6838\uFF09
  sandbox [--json]                       \u6C99\u7BB1/\u5BB9\u5668\u5168\u666F\uFF1A\u5BB9\u5668\u68C0\u6D4B/cgroup\u9650\u989D/\u6302\u8F7D/inode/fd
  scan <dir> [--json] [--hidden]         \u626B\u63CF\u76EE\u5F55\uFF1A\u6587\u4EF6\u6570/\u4F53\u79EF/\u76EE\u5F55\u5206\u5E03/\u6269\u5C55\u540D\u5206\u5E03
                                         --hidden \u5305\u542B .pnpm/.sea/.git \u7B49\u9690\u85CF\u76EE\u5F55
  top <dir> [--min 100] [--top 30]       \u5927\u6587\u4EF6\u6392\u884C
  dirs <dir> [--depth 2]                 \u76EE\u5F55\u4F53\u79EF\u6392\u884C
  policy <op> <path> [--rule]            \u5B89\u5168\u88C1\u51B3\uFF1Aop=read|clean-cache|clean-rule|write
                                         \u5C55\u793A\u8BE5\u64CD\u4F5C\u5BF9\u8BE5\u8DEF\u5F84\u662F\u5141\u8BB8/\u62D2\u7EDD/\u9700\u89C4\u5219\u53CA\u539F\u56E0
  caches [--json]                        \u5DF2\u77E5\u7F13\u5B58\u5360\u7528\u626B\u63CF
  clean-cache <id> [--json]              \u5B89\u5168\u6E05\u7406\u6307\u5B9A\u7F13\u5B58\uFF08\u767D\u540D\u5355\uFF0C\u771F\u5B9E\u91CA\u653E\u91CF\uFF09
  clean <dir> --ext .log --older 7       \u6309\u89C4\u5219\u6E05\u7406\u4EA7\u7269\uFF08\u9ED8\u8BA4\u53EA\u9884\u89C8\uFF0C\u52A0 --apply \u624D\u771F\u5220\uFF09
  procs [--json]                         \u8FDB\u7A0B\u5360\u7528\u6392\u884C\uFF08\u5185\u5B58/CPU\uFF09
  memopt [--json]                        \u91CA\u653E\u7CFB\u7EDF\u9875\u7F13\u5B58\uFF08\u9700 root\uFF09
  kill <pid> [--force]                   \u7ED3\u675F\u8FDB\u7A0B

  \u7F13\u5B58 id \u89C1 'caches' \u8F93\u51FA\u3002\u6240\u6709\u6E05\u7406\u64CD\u4F5C\u9ED8\u8BA4 dry-run\uFF0C\u5FC5\u987B\u663E\u5F0F --apply\u3002`);
      return;
    }
    case "info": {
      const [info, health, temps] = await Promise.all([
        getSystemInfoLinux(),
        getHealthLinux(),
        getTemperaturesLinux()
      ]);
      if (jsonMode()) {
        out({ info, health, temps });
        return;
      }
      console.log("===== \u7CFB\u7EDF\u771F\u5B9E\u6982\u51B5 =====");
      console.log(`\u4E3B\u673A      : ${info.host}  \u7528\u6237: ${info.user}  ${info.isAdmin ? "(root)" : ""}`);
      console.log(`\u7CFB\u7EDF      : ${info.osName}  ${info.arch}`);
      console.log(`\u5185\u6838/Node : ${import_node_os4.default.release()}  ${process.version}`);
      console.log(`CPU       : ${info.cpu}  ${info.cpuThreads} \u7EBF\u7A0B`);
      console.log(`\u5185\u5B58      : ${info.memoryGB} GB  \u5DF2\u7528 ${health.memLoad}%`);
      console.log(`\u8D1F\u8F7D      : ${health.cpuLoad}%  \u8FD0\u884C ${info.uptimeHours}h`);
      console.log(`\u78C1\u76D8      : \u603B ${health.diskTotalGB} GB / \u53EF\u7528 ${health.diskFreeGB} GB`);
      console.log(`\u7F51\u5361      : ${info.netAdapters.map((n) => n.name + "[" + n.ip.join(",") + "]").join("  ") || "(\u65E0)"}`);
      if (temps.length) console.log(`\u6E29\u5EA6      : ${temps.map((t) => `${t.name} ${t.celsius}\xB0C`).join("  ")}`);
      return;
    }
    case "sandbox": {
      const r = sandboxReport();
      if (jsonMode()) {
        out(r);
        return;
      }
      console.log("===== \u6C99\u7BB1 / \u5BB9\u5668\u5168\u666F\uFF08\u771F\u5B9E\u6570\u636E\uFF09=====");
      console.log(`\u5BB9\u5668\u73AF\u5883  : ${r.container.isContainer ? "\u662F" : "\u5426"}  runtime=${r.container.runtime}${r.container.containerId ? "  id=" + r.container.containerId : ""}`);
      if (r.container.evidence.length) console.log(`  \u8BC1\u636E     : ${r.container.evidence.join("; ")}`);
      console.log(`cgroup    : ${r.cgroup.version}  CPU\u4E0A\u9650=${r.cgroup.cpuQuota ?? "\u4E0D\u9650"}\u6838  \u5185\u5B58\u4E0A\u9650=${r.cgroup.memoryLimitMB ?? "\u4E0D\u9650"}MB  \u5DF2\u7528=${r.cgroup.memoryUsedMB ?? "?"}MB`);
      console.log(`\u6587\u4EF6\u53E5\u67C4  : ${r.fd.openFiles} / ${r.fd.maxFiles || "\u4E0D\u9650"}`);
      console.log(`Node\u5806    : ${r.nodeHeapMB} MB  \u903B\u8F91CPU=${r.threads}`);
      console.log(`
--- inode \u5360\u7528 TOP ---`);
      for (const i of r.inodes.slice(0, 8)) console.log(`  ${String(i.usePercent).padStart(3)}%  ${String(i.used).padStart(9)}/${i.total}  ${i.mountPoint}`);
      console.log(`
--- \u771F\u5B9E\u6302\u8F7D\u70B9\uFF08\u975E\u4F2A\u6587\u4EF6\u7CFB\u7EDF\uFF09---`);
      for (const m of r.mounts.slice(0, 12)) console.log(`  ${m.fstype.padEnd(8)} ${m.source.padEnd(24)} \u2192 ${m.mountPoint}`);
      return;
    }
    case "policy": {
      const op = argv[1] || "read";
      const target = argv[2];
      if (!target) fail("\u7528\u6CD5: policy <op> <path> [--rule]\uFF0Cop=read|clean-cache|clean-rule|write");
      const hasRule = has("rule");
      const d = decide(op, target, hasRule);
      out({ op, target, hasRule, verdict: d.verdict, class: d.class, normalized: d.normalized, reason: d.reason, explanation: explain(d) });
      return;
    }
    case "scan": {
      const dir = argv[1];
      if (!dir) fail("\u8BF7\u63D0\u4F9B\u76EE\u5F55\uFF0C\u4F8B\u5982: scan /path/to/project");
      const root = import_node_path4.default.resolve(dir);
      if (!import_node_fs4.default.existsSync(root)) fail("\u76EE\u5F55\u4E0D\u5B58\u5728: " + root);
      const maxFiles = arg("max-files") ? Number(arg("max-files")) : 5e5;
      const maxDepth = arg("depth") ? Number(arg("depth")) : 20;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12e4);
      let result;
      const includeHidden = has("hidden");
      try {
        result = scanFilesystem(root, { maxFiles, maxDepth, includeHidden, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
      if (jsonMode()) {
        out(result);
        return;
      }
      console.log(`===== \u626B\u63CF\u7ED3\u679C: ${root} =====`);
      console.log(`\u6587\u4EF6 ${result.files.toLocaleString()}  \u76EE\u5F55 ${result.dirs.toLocaleString()}  \u4F53\u79EF ${humanBytes(result.bytes)}  \u8017\u65F6 ${result.durationMs}ms${result.truncated ? "  [\u5DF2\u622A\u65AD]" : ""}`);
      console.log("\n--- \u6587\u4EF6\u6570 TOP \u76EE\u5F55\uFF08\u627E\u6587\u4EF6\u5927\u6237\uFF09---");
      for (const d of result.topDirs.slice(0, 15)) console.log(`  ${String(d.files).padStart(8)} \u6587\u4EF6  ${humanBytes(d.bytes).padStart(10)}  ${d.path}`);
      console.log("\n--- \u6269\u5C55\u540D\u5206\u5E03 TOP ---");
      for (const e of result.topExt.slice(0, 15)) console.log(`  ${String(e.files).padStart(8)} \u4E2A  ${humanBytes(e.bytes).padStart(10)}  ${e.ext}`);
      return;
    }
    case "top": {
      const dir = argv[1];
      if (!dir) fail("\u8BF7\u63D0\u4F9B\u76EE\u5F55");
      const root = import_node_path4.default.resolve(dir);
      if (!import_node_fs4.default.existsSync(root)) fail("\u76EE\u5F55\u4E0D\u5B58\u5728: " + root);
      const minMB = arg("min") ? Number(arg("min")) : 100;
      const top = arg("top") ? Number(arg("top")) : 30;
      const files = scanLargeFilesLinux(root, minMB, top);
      out(files.map((f) => ({ path: f.path, sizeMB: f.sizeMB, size: humanBytes(f.sizeMB * 1048576), mtime: new Date(f.mtime).toISOString() })));
      return;
    }
    case "dirs": {
      const dir = argv[1];
      if (!dir) fail("\u8BF7\u63D0\u4F9B\u76EE\u5F55");
      const root = import_node_path4.default.resolve(dir);
      if (!import_node_fs4.default.existsSync(root)) fail("\u76EE\u5F55\u4E0D\u5B58\u5728: " + root);
      const depth = arg("depth") ? Number(arg("depth")) : 2;
      const rows = dirSizesLinux(root, depth);
      out(rows.map((r) => ({ path: r.path, sizeMB: r.sizeMB, size: humanBytes(r.sizeMB * 1048576), files: r.files })));
      return;
    }
    case "caches": {
      const rows = scanAllCaches();
      if (jsonMode()) {
        out(rows);
        return;
      }
      console.log("===== \u5DF2\u77E5\u7F13\u5B58\u5360\u7528\uFF08\u771F\u5B9E\u626B\u63CF\uFF09=====");
      let total = 0;
      for (const r of rows) {
        total += r.sizeMB;
        console.log(`  ${String(r.sizeMB).padStart(9)} MB  ${String(r.files).padStart(7)} \u6587\u4EF6  ${r.id.padEnd(10)} ${r.label}${r.error ? "  (" + r.error + ")" : ""}`);
      }
      console.log(`  ${"\u2014".repeat(50)}
  \u5408\u8BA1 ${total.toFixed(1)} MB`);
      return;
    }
    case "clean-cache": {
      const id = argv[1];
      if (!id || !CACHE_TARGETS.find((t) => t.id === id)) {
        fail("\u672A\u77E5\u7F13\u5B58 id\u3002\u53EF\u7528: " + CACHE_TARGETS.map((t) => t.id).join(", "));
      }
      const before = scanCacheTarget(id);
      if (!has("apply")) {
        out({ id, dryRun: true, wouldFreeMB: before.sizeMB, files: before.files, hint: "\u8FD9\u662F\u9884\u89C8\u3002\u786E\u8BA4\u540E\u52A0 --apply \u771F\u6B63\u6E05\u7406\u3002" });
        return;
      }
      const r = await cleanCache(id);
      out(r);
      return;
    }
    case "clean": {
      const dir = argv[1];
      if (!dir) fail("\u8BF7\u63D0\u4F9B\u76EE\u5F55");
      const root = import_node_path4.default.resolve(dir);
      if (!import_node_fs4.default.existsSync(root)) fail("\u76EE\u5F55\u4E0D\u5B58\u5728: " + root);
      const ext = arg("ext") ? String(arg("ext")) : void 0;
      const olderDays = arg("older") ? Number(arg("older")) : void 0;
      const minMB = arg("min") ? Number(arg("min")) : void 0;
      const apply = has("apply");
      const hasRule = !!(ext || olderDays || minMB);
      const verdict = decide("clean-rule", root, hasRule);
      if (verdict.verdict !== "allow") fail(explain(verdict));
      const matches = [];
      const cutoff = olderDays ? Date.now() - olderDays * 864e5 : 0;
      const stack = [root];
      let guard = 0;
      while (stack.length && guard++ < 5e5) {
        const d = stack.pop();
        let entries;
        try {
          entries = import_node_fs4.default.readdirSync(d, { withFileTypes: true });
        } catch {
          continue;
        }
        for (const e of entries) {
          const full = import_node_path4.default.join(d, e.name);
          try {
            if (e.isDirectory()) {
              if (e.name.startsWith(".")) continue;
              stack.push(full);
              continue;
            }
            if (!e.isFile()) continue;
            if (ext && !e.name.toLowerCase().endsWith(ext.toLowerCase())) continue;
            const st = import_node_fs4.default.statSync(full);
            if (cutoff && st.mtimeMs > cutoff) continue;
            if (minMB && st.size < minMB * 1048576) continue;
            matches.push({ path: full, sizeMB: Math.round(st.size / 1048576 * 100) / 100, mtime: st.mtimeMs });
          } catch {
          }
        }
      }
      matches.sort((a, b) => b.sizeMB - a.sizeMB);
      const totalMB = Math.round(matches.reduce((s, f) => s + f.sizeMB, 0) * 10) / 10;
      const preview = matches.slice(0, 30);
      if (!apply) {
        out({
          root,
          dryRun: true,
          matchedFiles: matches.length,
          totalMB,
          rule: { ext, olderDays, minMB },
          preview: preview.map((f) => ({ path: f.path, sizeMB: f.sizeMB })),
          hint: "\u9884\u89C8\u6A21\u5F0F\uFF0C\u672A\u5220\u9664\u4EFB\u4F55\u6587\u4EF6\u3002\u786E\u8BA4\u540E\u52A0 --apply \u771F\u6B63\u5220\u9664\u3002"
        });
        return;
      }
      let deleted = 0, freedMB = 0, failed = 0;
      for (const f of matches) {
        try {
          import_node_fs4.default.unlinkSync(f.path);
          deleted++;
          freedMB += f.sizeMB;
        } catch {
          failed++;
        }
      }
      out({ root, applied: true, deleted, failed, freedMB: Math.round(freedMB * 10) / 10 });
      return;
    }
    case "procs": {
      const procs = await listProcessesLinux();
      const top = arg("top") ? Number(arg("top")) : 20;
      out(procs.slice(0, top).map((p) => ({ pid: p.pid, name: p.name, memMB: p.memMB, cpu: p.cpu, user: p.user })));
      return;
    }
    case "memopt": {
      out(await optimizeMemoryLinux());
      return;
    }
    case "kill": {
      const pid = Number(argv[1]);
      if (!Number.isInteger(pid)) fail("\u8BF7\u63D0\u4F9B\u5408\u6CD5 PID");
      out(await killProcessLinux(pid, has("force")));
      return;
    }
    default:
      fail("\u672A\u77E5\u547D\u4EE4: " + cmd2 + "\uFF08\u8F93\u5165 help \u67E5\u770B\u7528\u6CD5\uFF09");
  }
}
main().catch((e) => fail(e instanceof Error ? e.message : String(e)));
