#!/usr/bin/env node
'use strict';
/* ==========================================================================
   项目进度看板 · 局域网多人协同服务（多项目版）
   零第三方依赖：JSON 文件持久化 + 任务级并发合并 + 审计日志 + SSE 实时推送
   启动：node server.js [--port 8080]    （也可用 PORT 环境变量覆盖）
   Node.js >= 12（兼容 Win7 的 12.22.12）
   ========================================================================== */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const INDEX_FILE = path.join(DATA_DIR, 'projects.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backup');
const LEGACY_BOARD = path.join(DATA_DIR, 'board.json');
const LEGACY_HISTORY = path.join(DATA_DIR, 'history.json');

// 端口优先级：--port / -p 参数 > PORT 环境变量 > 默认 8080
const argPort = (() => {
  const idx = process.argv.findIndex(a => a === '--port' || a === '-p');
  if (idx < 0) return null;
  const raw = process.argv[idx + 1];
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    console.error('端口无效：' + raw + '（应为 1–65535 的整数）');
    process.exit(1);
  }
  return n;
})();
const PORT = argPort || Number(process.env.PORT) || 8080;
const MAX_BODY = 2 * 1024 * 1024;
const HISTORY_LIMIT = 30;
const AUDIT_LIMIT = 2000;
const HEARTBEAT_MS = 15000;
// 构建版本：每次改动部署包时递增，用于确认客户端访问到的是新服务
const BUILD = '3.8.6-service';

// 全局只读配置：管理员改 config.json 后重启服务生效，个人可在界面上临时覆盖部分项
const CONFIG_FILE = path.join(ROOT, 'config.json');
function loadConfig() {
  const raw = readJson(CONFIG_FILE, {});
  return {
    selectMode: raw && raw.selectMode === 'multi' ? 'multi' : 'single',
    tourEnabled: raw ? raw.tourEnabled !== false : true,
    timezone: normalizeTimezone(raw && raw.timezone),
    authMode: ['off', 'loose', 'strict'].includes(raw && raw.authMode) ? raw.authMode : 'off'
  };
}
// 时间显示口径：auto=跟随客户端本机时区；数字=固定 UTC 偏移小时；字符串=IANA 时区名
function normalizeTimezone(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.max(-12, Math.min(14, v));
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s || s === 'auto') return 'auto';
    if (/^-?\d+(\.\d+)?$/.test(s)) return Math.max(-12, Math.min(14, Number(s)));
    return /^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(s) ? s.slice(0, 64) : 'auto';
  }
  return 'auto';
}
const CONFIG = loadConfig();
const STARTED_AT = new Date().toISOString();

/* --------------------------- 角色与能力（auth.json） ---------------------------
   权限表独立于 board.settings（不参与协同同步、不会被界面保存覆盖），按文件 mtime 热加载。
   authMode: off=不启用（老部署零感知）/ loose=按昵称查角色表 / strict=预留访问码登录，当前解析同 loose。
   认证解析集中在 resolveIdentity，日后加登录只替换这一处，能力矩阵与 UI 不用改。            */
const AUTH_FILE = path.join(ROOT, 'auth.json');
const DENY_FILE = path.join(DATA_DIR, 'deny.jsonl');
const ROLE_LABEL = { viewer: '只读者', editor: '编辑者', manager: '项目管理员', admin: '系统管理员' };
const ROLE_CAPS = {
  viewer: [],
  editor: ['task:write'],
  manager: ['task:write', 'config:write', 'history:restore', 'project:write', 'auth:reload'],
  admin: ['task:write', 'config:write', 'history:restore', 'project:write', 'auth:reload', 'admin:reset', 'admin:manage']
};
let authCache = { mtime: -1, data: null };
function authConfig(force) {
  let mt = 0;
  try { mt = fs.statSync(AUTH_FILE).mtimeMs; } catch (e) { /* 文件不存在 */ }
  if (!force && authCache.data && mt === authCache.mtime) return authCache.data;
  const raw = readJson(AUTH_FILE, {}) || {};
  const roles = {};
  Object.keys(raw.roles || {}).forEach(k => {
    const v = String(raw.roles[k]);
    const key = String(k).trim().slice(0, 24);
    if (key && ROLE_CAPS[v]) roles[key] = v;
  });
  const defaultView = (raw.defaultView && typeof raw.defaultView === 'object') ? raw.defaultView : {};
  // defaultView 优先于 hiddenViews：对同一角色，默认要打开的视图不能被 hiddenViews 藏掉，
  // 否则「默认进成员视角」会被自己配的隐藏入口静默挡住（前端也做同样归一以兼容旧服务端）。
  const hiddenViews = {};
  Object.keys((raw.hiddenViews && typeof raw.hiddenViews === 'object') ? raw.hiddenViews : {}).forEach(r => {
    hiddenViews[r] = (Array.isArray(raw.hiddenViews[r]) ? raw.hiddenViews[r] : [])
      .filter(v => v !== defaultView[r]);
  });
  const data = {
    defaultRole: ROLE_CAPS[raw.defaultRole] ? raw.defaultRole : 'viewer',
    roles, defaultView, hiddenViews
  };
  authCache = { mtime: mt, data };
  return data;
}
function roleOf(name) {
  if (CONFIG.authMode === 'off') return '';
  const a = authConfig();
  return a.roles[String(name || '').slice(0, 24)] || a.defaultRole;
}
function resolveIdentity(req, body, q) {
  const name = String((body && body.userName) || (q && q.get('userName')) || '匿名成员').slice(0, 24);
  if (CONFIG.authMode === 'off') return { name, role: '', caps: ROLE_CAPS.admin, all: true };
  const role = roleOf(name);
  return { name, role, caps: ROLE_CAPS[role] || [], all: false };
}
function hasCap(id, cap) { return id.all || id.caps.indexOf(cap) >= 0; }
function deny(res, req, id, action, pid, cap) {
  try {
    appendJsonl(DENY_FILE, { ts: new Date().toISOString(), userName: id.name, role: id.role,
      action, projectId: pid || '', need: cap, ip: (req.socket && req.socket.remoteAddress) || '' });
  } catch (e) { /* 拒绝日志不影响业务 */ }
  sendJson(res, 403, { error: `当前身份「${id.name}」的角色「${ROLE_LABEL[id.role] || id.role}」无权执行：${action}`,
    role: id.role, need: cap });
}

const SAMPLE_TASKS = [
  { id: 's1', seq: 1, stage: '需求与设计', name: '需求调研', owner: '张伟', planStart: '2026-12-28', planEnd: '2026-12-29', actualStart: '2026-12-28', actualEnd: '2026-12-29', note: '按期完成，范围确认无变更' },
  { id: 's2', seq: 2, stage: '需求与设计', name: '方案设计', owner: '李娜', planStart: '2026-12-30', planEnd: '2027-01-01', actualStart: '2026-12-29', actualEnd: '2026-12-31', note: '提前 1 天启动并交付评审' },
  { id: 's3', seq: 3, stage: '开发与联调', name: '核心模块开发', owner: '王强', planStart: '2027-01-04', planEnd: '2027-01-06', actualStart: '2027-01-05', actualEnd: '2027-01-08', note: '依赖接口调整，延期 2 天' },
  { id: 's4', seq: 4, stage: '开发与联调', name: '接口联调', owner: '赵敏', planStart: '2027-01-07', planEnd: '2027-01-12', actualStart: '2027-01-07', actualEnd: '2027-01-10', note: '联调效率高于预期，提前 2 天' },
  { id: 's5', seq: 5, stage: '开发与联调', name: '前端页面开发', owner: '陈杰', planStart: '2027-01-08', planEnd: '2027-01-13', actualStart: '2027-01-09', actualEnd: '2027-01-13', note: '开始推迟 1 天，通过压缩工期按期交付' },
  { id: 's6', seq: 6, stage: '开发与联调', name: '系统集成测试', owner: '刘洋', planStart: '2027-01-13', planEnd: '2027-01-14', actualStart: '2027-01-14', actualEnd: '', note: '测试进行中，实际开始晚 1 天' },
  { id: 's7', seq: 7, stage: '验收与上线', name: '用户验收', owner: '孙丽', planStart: '2027-01-18', planEnd: '2027-01-19', actualStart: '', actualEnd: '', note: '待上游测试完成后启动' },
  { id: 's8', seq: 8, stage: '验收与上线', name: '正式上线', owner: '周涛', planStart: '2027-01-20', planEnd: '2027-01-20', actualStart: '', actualEnd: '', note: '计划上线窗口，待验收通过' }
];
const DEFAULT_DICT = {
  stages: ['需求与设计', '开发与联调', '验收与上线'],
  owners: ['张伟', '李娜', '王强', '赵敏', '陈杰', '刘洋', '孙丽', '周涛']
};
const DEFAULT_SETTINGS = { workdaysOnly: false, holidays: [], workdayOverrides: [] };
// 内置列与自定义字段的服务端白名单口径（与前端 BASE_COLUMNS 保持一致）
const BASE_COL_KEYS = ['seq', 'stage', 'name', 'owner', 'plan', 'actual', 'status'];
const DEFAULT_COLUMNS = [
  { key: 'seq', label: '序号', width: 42, visible: true },
  { key: 'stage', label: '阶段', width: 88, visible: true },
  { key: 'name', label: '任务名称', width: 136, visible: true },
  { key: 'owner', label: '负责人', width: 62, visible: true },
  { key: 'plan', label: '预计', width: 106, visible: true },
  { key: 'actual', label: '实际', width: 106, visible: true },
  { key: 'status', label: '状态', width: 132, visible: true }
];

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}
function writeJson(file, obj) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}
function readJsonl(file) {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => {
      try { return JSON.parse(line); } catch (e) { return null; }
    }).filter(Boolean);
  } catch (e) { return []; }
}
function appendJsonl(file, obj) {
  fs.appendFileSync(file, JSON.stringify(obj) + '\n', 'utf8');
  const lines = readJsonl(file);
  if (lines.length > AUDIT_LIMIT) {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, lines.slice(lines.length - AUDIT_LIMIT).map(l => JSON.stringify(l)).join('\n') + '\n', 'utf8');
    fs.renameSync(tmp, file);
  }
}
function safeId(id) { return /^[a-zA-Z0-9_-]{1,32}$/.test(String(id || '')) ? String(id) : null; }
function projectDir(id) { return path.join(DATA_DIR, 'p_' + id); }
function boardFile(id) { return path.join(projectDir(id), 'board.json'); }
function historyFile(id) { return path.join(projectDir(id), 'history.json'); }
function auditFile(id) { return path.join(projectDir(id), 'audit.jsonl'); }
// 每日备份的文件名日期用服务器本地日期，避免 UTC 零点前后归档到前一天
function stampTag() { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

/* --------------------------- 项目索引与迁移 --------------------------- */
let projects = readJson(INDEX_FILE, null);
if (!Array.isArray(projects)) {
  projects = [];
  if (fs.existsSync(LEGACY_BOARD)) {
    // 将单项目旧数据迁移为默认项目
    const id = 'default';
    fs.mkdirSync(projectDir(id), { recursive: true });
    fs.renameSync(LEGACY_BOARD, boardFile(id));
    if (fs.existsSync(LEGACY_HISTORY)) fs.renameSync(LEGACY_HISTORY, historyFile(id));
    const b = readJson(boardFile(id), null);
    projects.push({ id, name: '默认项目', createdAt: b && b.updatedAt || new Date().toISOString(), archived: false,
      taskCount: b && Array.isArray(b.tasks) ? b.tasks.length : 0 });
  } else {
    projects.push({ id: 'default', name: '默认项目', createdAt: new Date().toISOString(), archived: false, taskCount: 0 });
  }
  writeJson(INDEX_FILE, projects);
}
if (!projects.some(p => p.id === 'default')) {
  projects.unshift({ id: 'default', name: '默认项目', createdAt: new Date().toISOString(), archived: false, taskCount: 0 });
}
/* 任务 id 必须全局唯一：复制项目 / 新建项目沿用模板时会产生重复 id，
   多项目聚合视图里会导致“改 A 项目同名任务却动到 B 项目”。启动时统一去重。 */
function newTaskId() { return 't-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function ensureGloballyUniqueTaskIds() {
  const seen = new Set();
  let changed = 0;
  projects.forEach(p => {
    const f = boardFile(p.id);
    if (!fs.existsSync(f)) return;
    const b = readJson(f, null);
    if (!b || !Array.isArray(b.tasks)) return;
    let dirty = false;
    b.tasks.forEach(t => {
      if (!t.id || seen.has(t.id)) { t.id = newTaskId(); dirty = true; }
      seen.add(t.id);
    });
    if (dirty) { writeJson(f, b); changed++; }
  });
  return changed;
}
try { ensureGloballyUniqueTaskIds(); } catch (e) { /* 迁移失败不阻断启动 */ }
function defaultProjectId() {
  const active = projects.find(p => !p.archived);
  return active ? active.id : projects[0].id;
}
function projectMeta(id) { return projects.find(p => p.id === id); }
function syncIndexCount(id, board) {
  const p = projectMeta(id);
  if (p) { p.taskCount = board.tasks.length; writeJson(INDEX_FILE, projects); }
}
function loadBoard(id) {
  fs.mkdirSync(projectDir(id), { recursive: true });
  let b = readJson(boardFile(id), null);
  if (!b || !Array.isArray(b.tasks)) {
    b = { version: 1, updatedAt: new Date().toISOString(), updatedBy: '系统初始化',
      tasks: SAMPLE_TASKS.map(t => Object.assign({}, t, { code: '', rev: 1 })),
      dict: JSON.parse(JSON.stringify(DEFAULT_DICT)),
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) };
    ensureCodes(b.tasks);
    writeJson(boardFile(id), b);
  } else {
    let dirty = false;
    if (!b.dict || !Array.isArray(b.dict.stages) || !Array.isArray(b.dict.owners)) {
      b.dict = JSON.parse(JSON.stringify(DEFAULT_DICT)); dirty = true;
    }
    if (!b.settings) { b.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS)); dirty = true; }
    if (!Array.isArray(b.tasks)) b.tasks = [];
    let maxCode = 0;
    b.tasks.forEach(t => { const m = /^T-(\d+)$/.exec(String(t.code || '')); if (m) maxCode = Math.max(maxCode, Number(m[1])); });
    b.tasks.forEach((t, i) => {
      if (t.rev == null) { t.rev = 1; dirty = true; }
      if (t.code == null) { t.code = ''; dirty = true; }
      if (!t.code) { t.code = 'T-' + String(++maxCode).padStart(3, '0'); dirty = true; }
      if (!t.id) { t.id = 't-' + Math.random().toString(36).slice(2, 10); dirty = true; }
      if (t.seq == null) { t.seq = i + 1; dirty = true; }
      if (!['auto', 'force', 'off'].includes(t.criticalMode)) { t.criticalMode = 'auto'; dirty = true; }
    });
    if (dirty) writeJson(boardFile(id), b);
  }
  syncIndexCount(id, b);
  return b;
}
function loadHistory(id) {
  const h = readJson(historyFile(id), []);
  return Array.isArray(h) ? h : [];
}
function dailyBackup(id, board) {
  const tag = stampTag();
  const file = path.join(BACKUP_DIR, tag + '_' + id + '.json');
  if (!fs.existsSync(file)) {
    try { writeJson(file, board); } catch (e) { /* 备份失败不阻断主流程 */ }
  }
}

/* --------------------------- 在线连接（可跨项目订阅） --------------------------- */
// clientId -> { projectId: 主项目, pids: Set<projectId>, name, res, lastSeen }
const clients = new Map();
function clientsOf(projectId, includeAll) {
  return Array.from(clients.values()).filter(c => c.res && !c.res.writableEnded &&
    (includeAll || (c.pids ? c.pids.has(projectId) : c.projectId === projectId)));
}
function presenceOf(projectId) {
  const seen = new Map();
  for (const c of clientsOf(projectId)) seen.set(c.clientId, c.name);
  return { online: seen.size, members: Array.from(seen.values()) };
}
function broadcast(event, data, projectId, all) {
  for (const c of clientsOf(projectId, !!all)) sseWrite(c.res, event, data);
}
function broadcastPresence(projectId) {
  broadcast('presence', Object.assign({ type: 'presence', projectId }, presenceOf(projectId)), projectId);
}
function broadcastProjects() {
  broadcast('projects', { type: 'projects', projects }, null, true);
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}
function sseWrite(res, event, data) {
  try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch (e) { /* 忽略断开 */ }
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Error('请求体过大')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (e) { reject(new Error('JSON 格式错误')); }
    });
    req.on('error', reject);
  });
}

/* --------------------------- 校验与规范化 --------------------------- */
function normalizeTask(t, idx) {
  const s = v => String(v == null ? '' : v).trim();
  return {
    id: safeId(t.id) || s(t.id).slice(0, 48) || 't-' + Math.random().toString(36).slice(2, 10),
    seq: Number(t.seq) || idx + 1,
    code: s(t.code).slice(0, 24),
    rev: Number(t.rev) || 1,
    stage: s(t.stage).slice(0, 40),
    name: s(t.name).slice(0, 120),
    owner: s(t.owner).slice(0, 40),
    planStart: s(t.planStart), planEnd: s(t.planEnd),
    actualStart: s(t.actualStart), actualEnd: s(t.actualEnd),
    note: s(t.note).slice(0, 1000),
    deps: Array.isArray(t.deps) ? t.deps.map(s).filter(Boolean).slice(0, 20) : [],
    progress: Math.min(100, Math.max(0, Number(t.progress) || 0)),
    priority: ['高', '中', '低'].includes(t.priority) ? t.priority : '中',
    hours: Math.max(0, Number(t.hours) || 0),
    milestone: !!t.milestone,
    criticalMode: ['auto', 'force', 'off'].includes(t.criticalMode) ? t.criticalMode : 'auto',
    ext: cleanExt(t.ext)
  };
}
// 自定义字段值：键必须是 cf_ 前缀，值做长度/类型限制，随任务一起参与协同合并
function cleanExt(e) {
  const out = {};
  if (!e || typeof e !== 'object' || Array.isArray(e)) return out;
  Object.keys(e).slice(0, 40).forEach(k => {
    if (!/^cf_[a-zA-Z0-9_]{1,32}$/.test(k)) return;
    const v = e[k];
    if (v === null || v === undefined) return;
    out[k] = (typeof v === 'boolean' || typeof v === 'number' && Number.isFinite(v)) ? v : String(v).slice(0, 200);
  });
  return out;
}
function normalizeDict(d) {
  if (!d) return null;
  const clean = arr => Array.isArray(arr)
    ? Array.from(new Set(arr.map(v => String(v == null ? '' : v).trim().slice(0, 24)).filter(Boolean))).slice(0, 100)
    : null;
  const stages = clean(d.stages), owners = clean(d.owners);
  if (!stages || !owners) return null;
  return { stages, owners };
}
function cleanCustomFields(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  list.slice(0, 20).forEach(c => {
    if (!c || typeof c !== 'object') return;
    const key = /^cf_[a-zA-Z0-9_]{1,32}$/.test(String(c.key || '')) ? String(c.key) : null;
    if (!key || seen.has(key)) return;
    seen.add(key);
    const type = ['text', 'number', 'date', 'select', 'checkbox'].includes(c.type) ? c.type : 'text';
    out.push({
      key, label: String(c.label || '自定义字段').trim().slice(0, 24) || '自定义字段', type,
      options: type === 'select' && Array.isArray(c.options)
        ? Array.from(new Set(c.options.map(v => String(v == null ? '' : v).trim().slice(0, 24)).filter(Boolean))).slice(0, 30) : [],
      required: !!c.required, showInList: !!c.showInList,
      width: Math.max(60, Math.min(260, Number(c.width) || 100))
    });
  });
  return out;
}
function cleanColumns(list, cfs) {
  const cfs0 = cleanCustomFields(cfs);
  const valid = BASE_COL_KEYS.concat(cfs0.filter(c => c.showInList).map(c => 'ext.' + c.key));
  const base = c => Object.assign({}, c);
  if (!Array.isArray(list)) return DEFAULT_COLUMNS.map(base);
  const seen = new Set(), out = [];
  list.slice(0, 30).forEach(c => {
    if (!c || typeof c !== 'object') return;
    const key = String(c.key || '');
    if (!valid.includes(key) || seen.has(key)) return;
    seen.add(key);
    const locked = key === 'seq' || key === 'name';
    out.push({ key, label: String(c.label || '').trim().slice(0, 16) || key,
      width: Math.max(60, Math.min(260, Number(c.width) || 100)), visible: locked ? true : c.visible !== false });
  });
  // 核心列必须保留，避免配置损坏导致列表无法使用
  ['seq', 'name'].forEach(k => { if (!seen.has(k)) out.push(base(DEFAULT_COLUMNS.find(c => c.key === k))); });
  return out.length ? out : DEFAULT_COLUMNS.map(base);
}
function normalizeSettings(s) {
  if (!s || typeof s !== 'object') return null;
  const cleanDates = arr => Array.isArray(arr) ? arr.filter(v => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).slice(0, 200) : [];
  const baseline = {};
  if (s.baseline && typeof s.baseline === 'object') {
    for (const k of Object.keys(s.baseline).slice(0, 500)) {
      const b = s.baseline[k];
      if (b && typeof b === 'object' && validDate(String(b.planStart || '')) && validDate(String(b.planEnd || ''))) {
        baseline[String(k).slice(0, 48)] = { code: String(b.code || '').slice(0, 24),
          planStart: String(b.planStart || ''), planEnd: String(b.planEnd || '') };
      }
    }
  }
  return {
    workdaysOnly: !!s.workdaysOnly,
    holidays: cleanDates(s.holidays),
    workdayOverrides: cleanDates(s.workdayOverrides),
    showProgress: !!s.showProgress,
    groupByStage: !!s.groupByStage,
    showBaseline: !!s.showBaseline,
    showDeps: !!s.showDeps,
    baseline,
    readOnlyUsers: Array.isArray(s.readOnlyUsers)
      ? Array.from(new Set(s.readOnlyUsers.map(v => String(v == null ? '' : v).trim().slice(0, 24)).filter(Boolean))).slice(0, 50)
      : [],
    customFields: cleanCustomFields(s.customFields),
    columns: cleanColumns(s.columns, s.customFields)
  };
}
function validDate(v) { return !v || /^\d{4}-\d{2}-\d{2}$/.test(v); }
function validateTasks(tasks) {
  if (!Array.isArray(tasks) || tasks.length > 500) return false;
  const ids = new Set();
  return tasks.every(t => t && typeof t === 'object' &&
    validDate(String(t.planStart || '')) && validDate(String(t.planEnd || '')) &&
    validDate(String(t.actualStart || '')) && validDate(String(t.actualEnd || '')) &&
    !(t.id && ids.has(String(t.id))) && (ids.add(String(t.id)), true));
}
function renumber(tasks) {
  tasks.forEach((t, i) => { t.seq = i + 1; });
  return tasks;
}
function taskDiff(before, after) {
  const fields = ['code', 'stage', 'name', 'owner', 'planStart', 'planEnd', 'actualStart', 'actualEnd',
    'note', 'deps', 'progress', 'priority', 'hours', 'milestone', 'criticalMode'];
  // 新增/删除时一并列出填写过的字段，让变更日志能看清「新增/删掉了什么内容」
  const valuedFields = ['code', 'stage', 'name', 'owner', 'planStart', 'planEnd', 'actualStart', 'actualEnd',
    'note', 'deps', 'priority'];
  const hasValue = v => !(v === undefined || v === null || v === '' || v === false) &&
    !(Array.isArray(v) && !v.length) && !(v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
  // 自定义字段按 ext.<key> 展开成独立字段项，审计里能看到每个自定义字段的旧值→新值
  const putExt = (a, b, changed) => {
    const keys = new Set(Object.keys(a.ext || {}).concat(Object.keys(b.ext || {})));
    keys.forEach(k => {
      const x = (a.ext || {})[k], y = (b.ext || {})[k];
      if (JSON.stringify(x) !== JSON.stringify(y)) changed['ext.' + k] = [x, y];
    });
  };
  const byId = new Map(before.map(t => [t.id, t]));
  const result = [];
  for (const t of after) {
    const old = byId.get(t.id);
    if (!old) {
      const changed = {};
      valuedFields.forEach(f => { if (hasValue(t[f])) changed[f] = [null, t[f]]; });
      if (t.progress) changed.progress = [null, t.progress];
      if (t.hours) changed.hours = [null, t.hours];
      if (t.milestone) changed.milestone = [null, true];
      if (t.criticalMode && t.criticalMode !== 'auto') changed.criticalMode = [null, t.criticalMode];
      putExt({}, t, changed);
      result.push({ id: t.id, name: t.name, action: '新增', fields: changed });
      continue;
    }
    const changed = {};
    for (const f of fields) {
      const a = old[f], b = t[f];
      if (JSON.stringify(a) !== JSON.stringify(b)) changed[f] = [a, b];
    }
    putExt(old, t, changed);
    if (Object.keys(changed).length) result.push({ id: t.id, name: t.name, action: '修改', fields: changed });
  }
  for (const t of before) {
    if (!after.some(x => x.id === t.id)) {
      const changed = {};
      valuedFields.forEach(f => { if (hasValue(t[f])) changed[f] = [t[f], null]; });
      putExt(t, {}, changed);
      result.push({ id: t.id, name: t.name, action: '删除', fields: changed });
    }
  }
  if (!result.length && before.some((t, i) => after[i] && after[i].id !== t.id)) {
    result.push({ id: '', name: '（顺序调整）', action: '排序', fields: {} });
  }
  return result;
}

/* --------------------------- 提交与审计 --------------------------- */
function snapshot(id, prev) {
  const h = loadHistory(id);
  h.unshift({ version: prev.version, updatedAt: prev.updatedAt, updatedBy: prev.updatedBy,
    tasks: prev.tasks, dict: prev.dict, settings: prev.settings });
  writeJson(historyFile(id), h.slice(0, HISTORY_LIMIT));
}
function ensureCodes(tasks) {
  let max = 0;
  tasks.forEach(t => { const m = /^T-(\d+)$/.exec(String(t.code || '')); if (m) max = Math.max(max, Number(m[1])); });
  tasks.forEach(t => { if (!t.code) { t.code = 'T-' + String(++max).padStart(3, '0'); } });
  return tasks;
}
function commit(id, tasks, dict, settings, userName, clientId, actionLabel) {
  const prev = loadBoard(id);
  tasks = ensureCodes(tasks);
  snapshot(id, prev);
  const diff = taskDiff(prev.tasks, tasks);
  const board = {
    version: prev.version + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: String(userName || '匿名成员').slice(0, 24),
    tasks,
    dict: dict || prev.dict,
    settings: settings || prev.settings
  };
  writeJson(boardFile(id), board);
  syncIndexCount(id, board);
  // 任务数变化时立即广播项目索引，让所有客户端顶部「项目名 (N)」计数实时刷新
  if (board.tasks.length !== prev.tasks.length) broadcastProjects();
  dailyBackup(id, board);
  const entry = {
    ts: board.updatedAt, version: board.version, projectId: id,
    userName: board.updatedBy, role: roleOf(board.updatedBy), clientId: clientId || '',
    action: actionLabel || '更新', changes: diff
  };
  appendJsonl(auditFile(id), entry);
  broadcast('state', {
    type: 'state', projectId: id, version: board.version, updatedAt: board.updatedAt,
    updatedBy: board.updatedBy, sourceClientId: clientId || '',
    tasks: board.tasks, dict: board.dict, settings: board.settings,
    online: presenceOf(id).online
  }, id);
  broadcast('audit', { type: 'audit', projectId: id, entry }, id);
  return { version: board.version, updatedAt: board.updatedAt, updatedBy: board.updatedBy,
    tasks: board.tasks, dict: board.dict, settings: board.settings };
}

/* --------------------------- 任务级并发合并 --------------------------- */
function mergeByTouched(board, clientTasks, touchedIds, baseTaskRevs, dict, settings, order) {
  const serverById = new Map(board.tasks.map(t => [t.id, t]));
  const clientById = new Map(clientTasks.map(t => [t.id, t]));
  const touched = Array.from(new Set((touchedIds || []).map(String)));
  const conflicts = [];
  for (const tid of touched) {
    const baseRev = baseTaskRevs && baseTaskRevs[tid] != null ? Number(baseTaskRevs[tid]) : null;
    const srv = serverById.get(tid);
    const cli = clientById.get(tid);
    if (srv && cli && baseRev != null && srv.rev !== baseRev) {
      conflicts.push({ id: tid, name: srv.name, serverRev: srv.rev, baseRev, serverTask: srv, clientTask: cli });
    } else if (!srv && cli && baseRev != null) {
      // 客户端认为不存在，服务端已被他人新增
      conflicts.push({ id: tid, name: cli.name, serverRev: null, baseRev, serverTask: null, clientTask: cli });
    } else if (srv && !cli && baseRev != null && srv.rev !== baseRev) {
      conflicts.push({ id: tid, name: srv.name, serverRev: srv.rev, baseRev, serverTask: srv, clientTask: null });
    }
  }
  if (conflicts.length) return { conflicts };
  // 合并：保留服务端未被触碰的任务，用客户端触碰的任务替换/新增/删除
  const keep = board.tasks.filter(t => !touched.includes(t.id)).map(t => Object.assign({}, t));
  const applied = clientTasks.filter(t => touched.includes(t.id)).map(t => {
    const old = serverById.get(t.id);
    return Object.assign({}, t, { rev: old ? old.rev + 1 : 1 });
  });
  let merged = keep.concat(applied);
  if (Array.isArray(order) && order.length === merged.length) {
    const pos = new Map(order.map((id, i) => [String(id), i]));
    if (merged.every(t => pos.has(t.id))) {
      merged.sort((a, b) => pos.get(a.id) - pos.get(b.id));
    }
  }
  renumber(merged);
  return { tasks: merged, dict: dict || board.dict, settings: settings || board.settings };
}

const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/vendor/xlsx.full.min.js': ['vendor/xlsx.full.min.js', 'application/javascript; charset=utf-8'],
  '/manual.pdf': ['manual.pdf', 'application/pdf']
};

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname;
  const q = u.searchParams;

  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }

  /* ---------- 版本与运行状态：用于确认「重装是否生效」 ---------- */
  if (p === '/api/version' && req.method === 'GET') {
    sendJson(res, 200, {
      build: BUILD, pid: process.pid, port: PORT,
      startedAt: STARTED_AT, appDir: ROOT, node: process.version,
      dataDir: DATA_DIR, serviceMode: !!process.env.NSSM_SERVICE_NAME || process.env.GANTT_SERVICE === '1'
    });
    return;
  }

  /* ---------- 全局只读配置（config.json） ---------- */
  if (p === '/api/config' && req.method === 'GET') {
    const id = resolveIdentity(req, null, q);
    const a = authConfig();
    sendJson(res, 200, Object.assign({ build: BUILD }, CONFIG, {
      role: id.role, roleLabel: id.all ? '' : (ROLE_LABEL[id.role] || id.role),
      caps: id.all ? ROLE_CAPS.admin.slice() : id.caps.slice(), all: id.all,
      defaultView: a.defaultView, hiddenViews: a.hiddenViews
    }));
    return;
  }

  /* ---------- 重新载入角色表（改 auth.json 后不用重启服务） ---------- */
  if (p === '/api/auth/reload' && req.method === 'POST') {
    let body = {};
    try { body = await readBody(req); } catch (e) { /* 允许空请求体 */ }
    const id = resolveIdentity(req, body, q);
    if (!hasCap(id, 'auth:reload')) { deny(res, req, id, '重新载入权限', '', 'auth:reload'); return; }
    const a = authConfig(true);
    sendJson(res, 200, { ok: true, defaultRole: a.defaultRole, users: Object.keys(a.roles).length,
      build: BUILD, authMode: CONFIG.authMode });
    return;
  }

  /* ---------- 项目列表与 CRUD ---------- */
  if (p === '/api/projects' && req.method === 'GET') {
    sendJson(res, 200, { projects, defaultId: defaultProjectId() });
    return;
  }
  if (p === '/api/projects' && req.method === 'POST') {
    let body;
    try { body = await readBody(req); } catch (e) { sendJson(res, 400, { error: e.message }); return; }
    const action = String(body.action || '');
    const id = resolveIdentity(req, body, q);
    if (!hasCap(id, 'project:write')) { deny(res, req, id, '新建/复制/重命名/归档/删除项目', safeId(body.projectId), 'project:write'); return; }
    const pid = safeId(body.projectId);
    const name = String(body.name || '').trim().slice(0, 40);
    if (!name && action !== 'archive' && action !== 'unarchive') { sendJson(res, 400, { error: '项目名称不能为空' }); return; }
    if (action === 'create' || action === 'duplicate') {
      const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      fs.mkdirSync(projectDir(id), { recursive: true });
      if (action === 'duplicate' && pid && projectMeta(pid)) {
        const src = loadBoard(pid);
        const copy = Object.assign({}, src, {
          version: 1, updatedAt: new Date().toISOString(), updatedBy: String(body.userName || '复制项目').slice(0, 24),
          tasks: renumber(src.tasks.map(t => Object.assign({}, t, { id: newTaskId() })))
        });
        writeJson(boardFile(id), copy);
        const srcHist = loadHistory(pid);
        if (srcHist.length) writeJson(historyFile(id), srcHist);
        appendJsonl(auditFile(id), { ts: copy.updatedAt, version: 1, projectId: id, userName: copy.updatedBy, role: roleOf(copy.updatedBy),
          action: '复制项目', changes: [{ id: '', name: (projectMeta(pid) || {}).name || pid, action: '来源', fields: {} }] });
        syncIndexCount(id, copy);
      } else {
        const initTasks = SAMPLE_TASKS.map(t => Object.assign({}, t, { id: newTaskId(), code: '', rev: 1 }));
        writeJson(boardFile(id), { version: 1, updatedAt: new Date().toISOString(),
          updatedBy: String(body.userName || '创建项目').slice(0, 24),
          tasks: ensureCodes(initTasks),
          dict: JSON.parse(JSON.stringify(DEFAULT_DICT)),
          settings: JSON.parse(JSON.stringify(Object.assign({}, DEFAULT_SETTINGS, { customFields: [], columns: DEFAULT_COLUMNS }))) });
        syncIndexCount(id, loadBoard(id));
      }
      const meta = { id, name, createdAt: new Date().toISOString(), archived: false,
        taskCount: loadBoard(id).tasks.length };
      projects.push(meta);
      writeJson(INDEX_FILE, projects);
      broadcastProjects();
      sendJson(res, 200, { project: meta, projects });
      return;
    }
    const meta = projects.find(x => x.id === pid);
    if (!meta) { sendJson(res, 404, { error: '项目不存在' }); return; }
    if (action === 'rename') {
      meta.name = name;
      writeJson(INDEX_FILE, projects);
      const b = loadBoard(pid);
      appendJsonl(auditFile(pid), { ts: new Date().toISOString(), version: b.version, projectId: pid,
        userName: String(body.userName || '匿名成员').slice(0, 24), role: roleOf(body.userName), action: '重命名项目', changes: [{ id: '', name, action: '改名', fields: {} }] });
      broadcastProjects();
      sendJson(res, 200, { projects });
      return;
    }
    if (action === 'archive' || action === 'unarchive') {
      meta.archived = action === 'archive';
      writeJson(INDEX_FILE, projects);
      broadcastProjects();
      sendJson(res, 200, { projects });
      return;
    }
    if (action === 'delete') {
      if (projects.length <= 1) { sendJson(res, 400, { error: '至少保留一个项目' }); return; }
      projects = projects.filter(x => x.id !== pid);
      writeJson(INDEX_FILE, projects);
      try {
        const dir = projectDir(pid);
        if (fs.existsSync(dir)) {
          for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
          fs.rmdirSync(dir);
        }
      } catch (e) { /* 忽略删除文件失败 */ }
      broadcastProjects();
      sendJson(res, 200, { projects });
      return;
    }
    sendJson(res, 400, { error: '未知操作' });
    return;
  }

  /* ---------- 读取项目状态 ---------- */
  if (p === '/api/state' && req.method === 'GET') {
    let pid = safeId(q.get('projectId')) || defaultProjectId();
    if (!projectMeta(pid)) pid = defaultProjectId();
    const board = loadBoard(pid);
    sendJson(res, 200, Object.assign({ type: 'state', projectId: pid, projects }, board, presenceOf(pid)));
    return;
  }

  /* ---------- 一次读取多个项目（聚合视图 / 默认所有项目） ---------- */
  if (p === '/api/boards' && req.method === 'GET') {
    const rawIds = (q.get('ids') || '').trim();
    let ids = rawIds.split(',').map(x => safeId(x)).filter(Boolean).filter(id => projectMeta(id));
    if (!ids.length) ids = projects.map(x => x.id);
    const boards = {};
    const presence = {};
    ids.forEach(id => {
      boards[id] = loadBoard(id);
      presence[id] = presenceOf(id);
    });
    sendJson(res, 200, {
      type: 'boards', projects, defaultId: defaultProjectId(),
      ids, boards, presence
    });
    return;
  }

  /* ---------- 提交任务数据 ---------- */
  if (p === '/api/state' && req.method === 'POST') {
    let body;
    try { body = await readBody(req); } catch (e) { sendJson(res, 400, { error: e.message }); return; }
    if (!validateTasks(body.tasks)) { sendJson(res, 400, { error: '任务数据无效' }); return; }
    const incomingDict = normalizeDict(body.dict);
    if (body.dict && !incomingDict) { sendJson(res, 400, { error: '字典数据无效' }); return; }
    const incomingSettings = normalizeSettings(body.settings);
    const pid = safeId(body.projectId) || defaultProjectId();
    if (!projectMeta(pid)) { sendJson(res, 404, { error: '项目不存在' }); return; }
    const board = loadBoard(pid);
    const id = resolveIdentity(req, body, q);
    // off 模式保持旧行为（只读名单）；loose/strict 统一走能力矩阵
    if (CONFIG.authMode === 'off') {
      if ((board.settings.readOnlyUsers || []).includes(id.name)) {
        sendJson(res, 403, { error: '当前昵称在只读名单中，无法修改数据' });
        return;
      }
    } else {
      if (!hasCap(id, 'task:write')) { deny(res, req, id, '修改任务数据', pid, 'task:write'); return; }
      // 两边都过同一套归一化，避免旧 board 缺字段时被误判为「改了设置」
      const srvDict = normalizeDict(board.dict) || {};
      const srvSettings = normalizeSettings(board.settings) || {};
      const configChanged = (incomingDict && JSON.stringify(incomingDict) !== JSON.stringify(srvDict)) ||
        (incomingSettings && JSON.stringify(incomingSettings) !== JSON.stringify(srvSettings));
      if (configChanged && !hasCap(id, 'config:write')) {
        deny(res, req, id, '修改字典、字段或项目设置', pid, 'config:write'); return;
      }
    }
    const base = Number(body.baseVersion);
    const touched = Array.isArray(body.touchedIds) ? body.touchedIds.map(String) : null;
    const baseTaskRevs = body.baseTaskRevs || null;

    if (touched && baseTaskRevs && Number.isFinite(base)) {
      // 任务级并发合并模式
      const dictChanged = incomingDict && JSON.stringify(incomingDict) !== JSON.stringify(board.dict);
      const settingsChanged = incomingSettings && JSON.stringify(incomingSettings) !== JSON.stringify(board.settings);
      if ((dictChanged || settingsChanged) && base !== board.version) {
        sendJson(res, 409, { conflict: true, scope: 'config', version: board.version, updatedAt: board.updatedAt,
          updatedBy: board.updatedBy, tasks: board.tasks, dict: board.dict, settings: board.settings,
          conflicts: [] });
        return;
      }
      const merged = mergeByTouched(board, body.tasks.map(normalizeTask), touched, baseTaskRevs, incomingDict, incomingSettings, body.order);
      if (merged.conflicts && merged.conflicts.length) {
        sendJson(res, 409, { conflict: true, scope: 'task', version: board.version, updatedAt: board.updatedAt,
          updatedBy: board.updatedBy, tasks: board.tasks, dict: board.dict, settings: board.settings,
          conflicts: merged.conflicts });
        return;
      }
      sendJson(res, 200, commit(pid, merged.tasks, merged.dict, merged.settings, body.userName, body.clientId, '编辑任务'));
      return;
    }

    // 全表乐观锁模式（兼容批量导入 / 重置 / 旧客户端）
    if (!Number.isFinite(base) || base !== board.version) {
      sendJson(res, 409, { conflict: true, scope: 'table', version: board.version, updatedAt: board.updatedAt,
        updatedBy: board.updatedBy, tasks: board.tasks, dict: board.dict, settings: board.settings, conflicts: [] });
      return;
    }
    const tasks = renumber(body.tasks.map(normalizeTask));
    sendJson(res, 200, commit(pid, tasks, incomingDict, incomingSettings, body.userName, body.clientId, body.actionLabel || '全量更新'));
    return;
  }

  /* ---------- 历史与恢复 ---------- */
  if (p === '/api/history' && req.method === 'GET') {
    const pid = safeId(q.get('projectId')) || defaultProjectId();
    const h = loadHistory(pid);
    sendJson(res, 200, { projectId: pid, history: h.map(x => ({
      version: x.version, updatedAt: x.updatedAt, updatedBy: x.updatedBy, count: x.tasks.length
    })) });
    return;
  }
  if (p === '/api/restore' && req.method === 'POST') {
    let body;
    try { body = await readBody(req); } catch (e) { sendJson(res, 400, { error: e.message }); return; }
    const rid = resolveIdentity(req, body, q);
    if (!hasCap(rid, 'history:restore')) { deny(res, req, rid, '恢复历史版本', safeId(body.projectId), 'history:restore'); return; }
    const pid = safeId(body.projectId) || defaultProjectId();
    const target = loadHistory(pid).find(h => h.version === Number(body.version));
    if (!target) { sendJson(res, 404, { error: '未找到该历史版本' }); return; }
    const board = loadBoard(pid);
    if (Number(body.baseVersion) !== board.version) {
      sendJson(res, 409, { conflict: true, scope: 'table', version: board.version, tasks: board.tasks, conflicts: [] });
      return;
    }
    sendJson(res, 200, commit(pid, renumber(target.tasks.map(normalizeTask)), normalizeDict(target.dict),
      normalizeSettings(target.settings), body.userName || '恢复历史', body.clientId, '恢复历史版本 v' + target.version));
    return;
  }

  /* ---------- 操作审计 ---------- */
  if (p === '/api/audit' && req.method === 'GET') {
    const pid = safeId(q.get('projectId')) || defaultProjectId();
    const limit = Math.min(200, Math.max(1, Number(q.get('limit')) || 60));
    const lines = readJsonl(auditFile(pid));
    sendJson(res, 200, { projectId: pid, audit: lines.slice(-limit).reverse() });
    return;
  }

  /* ---------- SSE 实时推送（支持一次订阅多个项目） ---------- */
  if (p === '/api/events' && req.method === 'GET') {
    const clientId = (q.get('clientId') || '').slice(0, 64) || 'anon-' + Math.random().toString(36).slice(2);
    const name = (q.get('userName') || '匿名成员').slice(0, 24);
    const rawIds = (q.get('ids') || '').trim();
    let pids = rawIds.split(',').map(x => safeId(x)).filter(Boolean).filter(id => projectMeta(id));
    if (!pids.length) {
      let pid = safeId(q.get('projectId')) || defaultProjectId();
      if (!projectMeta(pid)) pid = defaultProjectId();
      pids = [pid];
    }
    const pid = pids[0];
    const board = loadBoard(pid);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(': connected\n\n');
    const entry = { clientId, projectId: pid, pids: new Set(pids), name, res, lastSeen: Date.now() };
    clients.set(clientId, entry);
    sseWrite(res, 'hello', Object.assign({ type: 'hello', projectId: pid, pids, version: board.version, dict: board.dict, settings: board.settings }, presenceOf(pid)));
    sseWrite(res, 'projects', { type: 'projects', projects });
    pids.forEach(x => broadcastPresence(x));
    req.on('close', () => {
      if (clients.get(clientId) === entry) clients.delete(clientId);
      pids.forEach(x => broadcastPresence(x));
    });
    return;
  }

  if (STATIC[p] && (req.method === 'GET' || req.method === 'HEAD')) {
    const file = path.join(ROOT, STATIC[p][0]);
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(500); res.end('读取文件失败'); return; }
      // 覆盖部署文件后必须让浏览器拿到新版本，禁用一切缓存
      res.writeHead(200, {
        'Content-Type': STATIC[p][1],
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'Pragma': 'no-cache',
        'Expires': '0',
        'X-Build': BUILD
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
    return;
  }
  sendJson(res, 404, { error: '未找到资源' });
});

setInterval(() => {
  for (const [id, c] of clients) {
    try { c.res.write(': ping\n\n'); c.lastSeen = Date.now(); }
    catch (e) { clients.delete(id); }
  }
  for (const p of projects) broadcastPresence(p.id);
}, HEARTBEAT_MS);

server.on('error', err => {
  if (err && err.code === 'EADDRINUSE') {
    console.error('[ERROR] 端口 ' + PORT + ' 已被占用：请先运行 stop-service.bat 停止旧服务，或修改 port.txt 换端口。');
  } else {
    console.error('[ERROR] 服务启动失败：' + (err && err.message));
  }
  // 不要删除 server.pid：启动失败的实例从未写过它，删掉会误伤正在运行的旧实例
  process.exit(1);
});

const PID_FILE = path.join(DATA_DIR, 'server.pid');
server.listen(PORT, '0.0.0.0', () => {
  const ips = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const n of list || []) {
      if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
    }
  }
  // 记录进程号，供安装/卸载脚本精确停止旧实例；仅当文件属于当前进程时才清理
  try { fs.writeFileSync(PID_FILE, String(process.pid), 'utf8'); } catch (e) {}
  const removePid = () => {
    try { if (fs.readFileSync(PID_FILE, 'utf8').trim() === String(process.pid)) fs.unlinkSync(PID_FILE); } catch (e) {}
  };
  process.on('exit', removePid);
  process.on('SIGINT', () => { removePid(); process.exit(0); });
  process.on('SIGTERM', () => { removePid(); process.exit(0); });

  console.log('项目进度看板 · 局域网多项目协同服务已启动');
  console.log('构建版本：' + BUILD + '  |  进程号：' + process.pid + '  |  Node ' + process.version);
  console.log('监听端口：' + PORT + '  |  数据目录：' + DATA_DIR);
  console.log('局域网访问地址：' + (ips.length ? ips.map(ip => `http://${ip}:${PORT}`).join(' , ') : `http://<本机内网IP>:${PORT}`));
});
