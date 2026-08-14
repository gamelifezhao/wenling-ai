import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Brain,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Import,
  LoaderCircle,
  MessageSquare,
  PencilLine,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  Sparkles,
  Tags,
  Trash2,
  WandSparkles
} from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import {
  chooseWorkspace,
  createProject,
  addChapter,
  deleteChapter,
  deleteProject,
  generateLocalText,
  generateLocalTextStream,
  getApiSettings,
  importProject,
  isDesktop,
  loadGenerationJobs,
  loadProject,
  loadWorkspace,
  revealApiKey,
  saveChapter,
  saveApiSettings,
  saveGenerationJobs,
  saveProjectDetails,
  saveTextFile,
  setWorkspace as setWorkspaceDirectory,
  testApiConnection
} from "./desktop.js";

const LOCAL_USER_ID = "local-user";
const LOCAL_AUTH = Object.freeze({
  user: Object.freeze({ id: LOCAL_USER_ID, username: "本地用户" })
});

function formatRelativeTime(value) {
  const timestamp = new Date(value).getTime();
  if (!timestamp) return "尚未编辑";
  const diffMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (diffMinutes < 1) return "刚刚编辑";
  if (diffMinutes < 60) return `${diffMinutes} 分钟前编辑`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} 小时前编辑`;
  return `${Math.floor(diffHours / 24)} 天前编辑`;
}

function readError(error) {
  return error instanceof Error ? error.message : String(error || "发生未知错误");
}

const DEFAULT_API_SETTINGS = Object.freeze({
  provider: "openai-compatible",
  baseUrl: "",
  model: "",
  temperature: "0.78",
  maxTokens: "1800",
  apiKeyConfigured: false,
  updatedAt: ""
});

const SAVED_API_KEY_MASK = "••••••••••••••••";

function AppBrand({ compact = false }) {
  const [version, setVersion] = useState("");

  useEffect(() => {
    getVersion().then(setVersion).catch(() => undefined);
  }, []);

  return (
    <div className="app-brand">
      <div className={`brand-symbol${compact ? " small" : ""}`}><Sparkles size={compact ? 19 : 22} /></div>
      <div className="app-brand-copy">
        <div className="app-brand-title-row">
          <strong>文灵 AI</strong>
          {version ? <span className="app-version" title="客户端版本">v{version}</span> : null}
        </div>
        <span className="app-brand-subtitle">作品工作台</span>
      </div>
    </div>
  );
}

const MEMORY_TYPE_LABEL = {
  character: "角色",
  ally: "配角",
  item: "道具",
  event: "情节",
  location: "地点"
};

const MEMORY_SCOPE_LABEL = {
  core: "核心",
  recent: "近期",
  archive: "归档"
};

const MEMORY_IMPORTANCE_LABEL = {
  critical: "关键",
  normal: "普通",
  temporary: "临时",
  low: "低"
};

const MEMORY_CONTEXT_MODE_LABEL = {
  auto: "自动",
  manual: "手动",
  off: "停用"
};

const MEMORY_DRAFT_ACTION_LABEL = {
  create: "新建",
  update: "更新",
  merge: "合并",
  ignore: "忽略"
};

const GENERATION_JOB_STATUS_LABEL = {
  idle: "空闲",
  waiting: "等待中",
  running: "生成中",
  done: "已完成",
  failed: "失败",
  paused: "已暂停",
  stopped: "已停止"
};

const GENERATION_QUEUE_SCHEMA = "wenling-generation-jobs-v1";

const MEMORY_SCOPE_ORDER = ["core", "recent", "archive"];
const MEMORY_TYPE_ORDER = ["character", "ally", "item", "event", "location"];
const MEMORY_IMPORTANCE_ORDER = ["critical", "normal", "temporary", "low"];
const MEMORY_HISTORY_LIMIT = 30;

const DEFAULT_VOLUME_PRESET = {
  volumeCount: "3",
  chaptersPerVolume: "20",
  targetWords: "2000"
};

const DEFAULT_SKILLS = [
  {
    id: "skill-continuity",
    name: "连续性守护",
    type: "memory",
    description: "严格继承已选角色、道具、关系和事件，不随手改设定。",
    prompt: "写作时优先遵守已选剧情记忆。角色的所有权、关系、伤势、承诺、地点和道具状态不得无故改变；如果要改变，必须在正文中写出原因和过程。",
    enabled: true
  },
  {
    id: "skill-human-tone",
    name: "降低 AI 味",
    type: "style",
    description: "减少模板化解释，改用动作、细节和潜台词推进。",
    prompt: "避免总结式、讲道理式、设定说明式句子。用具体动作、短对白、环境细节和人物反应表现信息；不要频繁使用“他意识到”“这意味着”“命运”等泛化表达。",
    enabled: true
  },
  {
    id: "skill-foreshadow",
    name: "伏笔回收",
    type: "plot",
    description: "让旧道具、旧承诺和旧人物在新章节里自然发挥作用。",
    prompt: "优先寻找已选记忆中可以回收的伏笔，让一个旧道具、旧人物或旧承诺在本章产生具体影响，但不要生硬点名解释。",
    enabled: false
  },
  {
    id: "skill-memory-extraction",
    name: "章节记忆提取",
    type: "memory",
    description: "从当前章节正文中提取可复用的角色、道具、事件和地点记忆。",
    prompt: "只提取已经发生或明确出现的事实，不补写、不脑补。每条记忆要写清它对后续有什么约束。",
    enabled: true
  }
];

const OUTLINE_FIELDS = [
  ["synopsis", "简介", "20-50字，写清故事卖点、主角处境和核心悬念。"],
  ["mainArc", "全书主线", "主角长期目标、核心冲突、最终选择。"],
  ["actPlan", "阶段规划", "开端、推进、转折、收束；也可以按分卷记录。"],
  ["chapterPlan", "章节计划", "第1章、第2章、第3章……每章一句目标。"],
  ["foreshadowPlan", "悬念与铺垫", "记录读者会被什么问题钩住，哪些线索后续兑现。"]
];

const GENRE_OPTIONS = [
  "玄幻", "仙侠", "都市", "都市异能", "现实", "职场商战", "青春校园", "古代言情", "古言权谋", "历史",
  "科幻", "末日废土", "赛博朋克", "悬疑", "推理", "惊悚", "无限流", "系统流", "穿越", "重生",
  "种田", "美食", "轻小说", "同人衍生", "短篇"
];

const STYLE_OPTIONS = [
  "冷静、细节、低解释感",
  "快节奏、强冲突、爽点密集",
  "悬疑、压迫、信息差",
  "电影感、强画面、短对白",
  "克制、留白、潜台词",
  "热血、升级、强反馈",
  "温柔、治愈、生活质感",
  "权谋、拉扯、多方博弈",
  "幽默、轻快、吐槽感",
  "群像、多线、命运交错",
  "硬核设定、逻辑推演、规则清晰",
  "悬念钩子、章节末反转"
];

const NEW_PROJECT_TEMPLATE = {
  schema: "wenling-ai-project-v1",
  project: {
    title: "雾桥夜行",
    genre: "东方奇幻 / 悬疑",
    style: "冷静、细节、低解释感",
    volumeCount: "3",
    chaptersPerVolume: "20",
    targetWords: "2000",
    premise: "主角林照在边城调查一场失踪案，逐渐发现旧王朝留下的器物仍在影响活人。",
    seedContent: "这里可以粘贴你已经手写的样章、人物设定、世界观规则、文风样例。",
    outline: {
      synopsis: "边城雾桥频发失踪，林照循着旧铜铃声追查真相。",
      mainArc: "林照从边城失踪案切入，逐步发现旧王朝器物仍在选择和影响活人。",
      actPlan: "第1卷：边城失踪案。第2卷：旧王朝器物。第3卷：真相与代价。",
      chapterPlan: "第1章：林照抵达边城，发现失踪案和旧铜铃有关。\n第2章：林照追查铃声来源，遇见隐瞒线索的人。",
      foreshadowPlan: "旧铜铃会让人在雾中回头，后续成为追踪失踪者的关键。"
    },
    chapters: [
      {
        id: "chapter-1",
        number: 1,
        title: "雾桥",
        goal: "林照抵达边城，发现失踪案和旧铜铃有关。",
        summary: "林照来到边城，听见雾桥下传来铜铃声。",
        content: "这里粘贴你已经写好的第1章正文。"
      }
    ],
    memoryHistory: [],
    memory: [
      {
        id: "mem-1",
        type: "character",
        scope: "core",
        name: "林照",
        chapter: "1",
        meta: "主角",
        summary: "沉默谨慎，擅长观察细节，正在调查边城失踪案。",
        selected: true
      }
    ]
  }
};

function apiKeyDraft(value) {
  return String(value || "").replaceAll(SAVED_API_KEY_MASK, "").trim();
}

function apiKeyDisplay(configured) {
  return configured ? SAVED_API_KEY_MASK : "";
}

function normalizeLocalApiSettings(value = {}) {
  return {
    ...DEFAULT_API_SETTINGS,
    ...value,
    baseUrl: value.baseUrl ?? value.base_url ?? DEFAULT_API_SETTINGS.baseUrl,
    maxTokens: value.maxTokens ?? value.max_tokens ?? DEFAULT_API_SETTINGS.maxTokens,
    apiKeyConfigured: Boolean(value.apiKeyConfigured ?? value.api_key_configured)
  };
}

function withTimeout(promise, timeoutMs, message) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = window.setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => window.clearTimeout(timeoutId));
}

function trimPromptText(value, limit) {
  const text = String(value || "").trim();
  return text.length > limit ? text.slice(text.length - limit) : text;
}

function chapterGenerationMaxTokens(project) {
  const targetWords = Number(project?.targetWords || 0);
  const estimated = Number.isFinite(targetWords) && targetWords > 0 ? Math.ceil(targetWords * 3) : 6000;
  return Math.min(16_000, Math.max(4096, estimated));
}

function countText(value) {
  return String(value || "").trim().length;
}

function uid(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const OUTLINE_VALUE_LABELS = Object.freeze({
  title: "标题",
  name: "名称",
  summary: "概要",
  description: "说明",
  content: "内容",
  goal: "目标",
  conflict: "冲突",
  stage: "阶段",
  volume: "卷",
  chapter: "章节",
  chapterNumber: "章节",
  chapter_number: "章节",
  event: "事件",
  development: "发展",
  turningPoint: "转折",
  turning_point: "转折",
  clue: "线索",
  setup: "铺垫",
  hook: "悬念",
  payoff: "回收",
  placement: "埋设章节",
  placements: "埋设章节",
  chapterRange: "出现章节",
  chapter_range: "出现章节",
  range: "出现章节",
  resolution: "兑现",
  ending: "结局"
});

const LEGACY_OUTLINE_LABELS = Object.freeze({
  placement: "埋设章节",
  placements: "埋设章节",
  setup: "铺垫",
  payoff: "回收",
  chapterRange: "出现章节",
  chapter_range: "出现章节"
});

function translateLegacyOutlineLabels(text) {
  return text.replace(/(^|[\n;；])\s*(placement|placements|setup|payoff|chapterRange|chapter_range)\s*[:：]/gi, (match, prefix, key) => {
    return `${prefix}${LEGACY_OUTLINE_LABELS[key] || key}：`;
  });
}

function outlineValueToText(value, depth = 0) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") {
    const text = value.trim();
    return /^(?:\[object Object\][,，;；\s]*)+$/.test(text) ? "" : translateLegacyOutlineLabels(text);
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value
      .map((item, index) => {
        const text = outlineValueToText(item, depth + 1);
        return text ? `${index + 1}. ${text}` : "";
      })
      .filter(Boolean)
      .join("\n");
  }
  if (typeof value === "object") {
    return Object.entries(value)
      .filter(([, item]) => item !== null && item !== undefined && item !== "")
      .map(([key, item]) => {
        const text = outlineValueToText(item, depth + 1);
        if (!text) return "";
        return `${OUTLINE_VALUE_LABELS[key] || key}：${text}`;
      })
      .filter(Boolean)
      .join(depth ? "；" : "\n");
  }
  return "";
}

function normalizeOutline(outline = {}) {
  const source = outline && typeof outline === "object" && !Array.isArray(outline) ? outline : {};
  return {
    synopsis: outlineValueToText(source.synopsis ?? source.summary),
    mainArc: outlineValueToText(source.mainArc ?? source.main_arc ?? source.plot),
    actPlan: outlineValueToText(source.actPlan ?? source.act_plan ?? source.stages ?? source.volumes),
    chapterPlan: outlineValueToText(source.chapterPlan ?? source.chapter_plan ?? source.chapters),
    foreshadowPlan: outlineValueToText(source.foreshadowPlan ?? source.foreshadow_plan ?? source.foreshadows ?? source.clues)
  };
}

function normalizeMemoryImportance(value, entry = {}) {
  const normalized = String(value || "").trim().toLowerCase();
  if (MEMORY_IMPORTANCE_LABEL[normalized]) return normalized;
  const scope = inferMemoryScope(entry);
  if (scope === "core") return "critical";
  if (scope === "archive") return "low";
  if (/(临时|短期|本章|最近)/.test(`${entry.name || ""} ${entry.meta || ""} ${entry.summary || ""}`)) return "temporary";
  return "normal";
}

function normalizeMemoryContextMode(value, entry = {}) {
  const normalized = String(value || "").trim().toLowerCase();
  if (MEMORY_CONTEXT_MODE_LABEL[normalized]) return normalized;
  if (entry.scope === "archive" || entry.selected === false) return "off";
  return "auto";
}

function normalizeMemorySourceChapters(entry = {}) {
  if (Array.isArray(entry.sourceChapters)) return compactUnique(entry.sourceChapters);
  if (Array.isArray(entry.source_chapters)) return compactUnique(entry.source_chapters);
  return compactUnique(String(entry.chapter || "").split(/[\/,，、\s]+/));
}

function normalizeMemoryTimeline(entry = {}, id, chapter, summary) {
  const rawTimeline = Array.isArray(entry.timeline) ? entry.timeline : [];
  const timeline = rawTimeline
    .map((item, index) => ({
      id: String(item?.id || `${id}-timeline-${index}`),
      chapter: String(item?.chapter || ""),
      fact: String(item?.fact || item?.summary || item?.content || "").trim(),
      createdAt: String(item?.createdAt || item?.created_at || entry.updatedAt || entry.updated_at || "")
    }))
    .filter((item) => item.fact);
  if (timeline.length) return timeline;
  if (!String(summary || "").trim()) return [];
  return [{
    id: `${id}-timeline-0`,
    chapter: String(chapter || ""),
    fact: trimPromptText(summary, 260),
    createdAt: String(entry.updatedAt || entry.updated_at || entry.createdAt || entry.created_at || "")
  }];
}

function normalizeMemoryEntityKey(entry = {}, type, name, id) {
  const existing = String(entry.entityKey || entry.entity_key || "").trim();
  if (existing) return existing;
  if (type === "event") return "";
  const key = normalizeMemoryKey(name || entry.meta || entry.summary).slice(0, 36);
  return key ? `${type}:${key}` : `${type}:${id}`;
}

function normalizeMemoryEntry(entry = {}, index = 0) {
  const id = String(entry.id || `memory-${index + 1}`);
  const type = normalizeMemoryType(entry.type);
  const name = String(entry.name || "").trim();
  const chapter = String(entry.chapter || "");
  const meta = String(entry.meta || "").trim();
  const summary = String(entry.summary || "").trim();
  const scope = inferMemoryScope({ ...entry, type, name, meta, summary });
  const contextMode = normalizeMemoryContextMode(entry.contextMode || entry.context_mode, { ...entry, scope });
  const selected = scope !== "archive" && contextMode !== "off" && entry.selected !== false;
  return {
    ...entry,
    id,
    type,
    scope,
    name,
    chapter,
    meta,
    summary,
    selected,
    importance: normalizeMemoryImportance(entry.importance, { ...entry, scope, type, name, meta, summary }),
    contextMode,
    entityKey: normalizeMemoryEntityKey(entry, type, name, id),
    currentState: String(entry.currentState || entry.current_state || summary || "").trim(),
    timeline: normalizeMemoryTimeline(entry, id, chapter, summary),
    sourceChapters: normalizeMemorySourceChapters({ ...entry, chapter }),
    stage: String(entry.stage || "").trim(),
    updatedAt: String(entry.updatedAt || entry.updated_at || "")
  };
}

function normalizeMemoryHistory(history = []) {
  if (!Array.isArray(history)) return [];
  return history
    .filter((record) => record && typeof record === "object")
    .map((record, index) => ({
      id: String(record.id || `memory-op-${index + 1}`),
      label: String(record.label || "记忆操作"),
      detail: String(record.detail || ""),
      before: Array.isArray(record.before) ? record.before.map(normalizeMemoryEntry) : [],
      after: Array.isArray(record.after) ? record.after.map(normalizeMemoryEntry) : [],
      createdAt: record.createdAt || record.created_at || Date.now(),
      undoneAt: record.undoneAt || record.undone_at || "",
      actor: record.actor || "user"
    }))
    .slice(0, MEMORY_HISTORY_LIMIT);
}

function normalizeProjectDocument(project = {}) {
  const chapters = Array.isArray(project.chapters) ? project.chapters : [];
  return {
    ...project,
    premise: project.premise || "",
    seedContent: project.seedContent || project.seed_content || "",
    volumeCount: String(project.volumeCount || project.volume_count || DEFAULT_VOLUME_PRESET.volumeCount),
    chaptersPerVolume: String(project.chaptersPerVolume || project.chapters_per_volume || DEFAULT_VOLUME_PRESET.chaptersPerVolume),
    targetWords: String(project.targetWords || project.target_words || DEFAULT_VOLUME_PRESET.targetWords),
    outline: normalizeOutline(project.outline),
    memory: Array.isArray(project.memory) ? project.memory.map(normalizeMemoryEntry) : [],
    memoryHistory: normalizeMemoryHistory(project.memoryHistory || project.memory_history),
    skills: Array.isArray(project.skills) && project.skills.length ? project.skills : DEFAULT_SKILLS.map((skill) => ({ ...skill })),
    chatMessages: Array.isArray(project.chatMessages || project.chat_messages) ? (project.chatMessages || project.chat_messages) : [],
    chapters: chapters.map((chapter, index) => ({
      id: chapter.id || uid("chapter"),
      number: Number(chapter.number || index + 1),
      title: chapter.title || `第 ${index + 1} 章`,
      goal: chapter.goal || "",
      summary: chapter.summary || "",
      content: chapter.content || ""
    }))
  };
}

function selectedProjectMemories(project) {
  return (project?.memory || []).filter((entry) => entry?.selected !== false && entry?.contextMode !== "off" && entry?.scope !== "archive");
}

function memoryRelatesToChapter(entry, chapter) {
  if (!chapter) return false;
  const chapterNumber = Number(chapter.number || 0);
  const sourceChapters = Array.isArray(entry.sourceChapters) ? entry.sourceChapters : [];
  if (sourceChapters.some((item) => Number.parseInt(String(item).replace(/[^\d]/g, ""), 10) === chapterNumber)) return true;
  if (memoryChapterValue(entry) === chapterNumber) return true;
  const chapterText = normalizeMemoryKey(`${chapter.title || ""} ${chapter.goal || ""} ${chapter.summary || ""}`);
  const nameKey = normalizeMemoryKey(entry.name);
  if (nameKey.length >= 2 && chapterText.includes(nameKey)) return true;
  const entityKey = normalizeMemoryKey(String(entry.entityKey || "").split(":").pop());
  return entityKey.length >= 2 && chapterText.includes(entityKey);
}

function contextProjectMemories(project, chapter) {
  const source = selectedProjectMemories(project).map(normalizeMemoryEntry);
  const output = new Map();
  const push = (entry, reason) => {
    if (!entry?.id || output.has(entry.id)) return;
    output.set(entry.id, { ...entry, contextReason: reason });
  };
  source
    .filter((entry) => entry.scope === "core" || entry.importance === "critical")
    .sort(sortMemoriesByContext)
    .forEach((entry) => push(entry, "核心"));
  source
    .filter((entry) => memoryRelatesToChapter(entry, chapter))
    .sort(sortMemoriesByContext)
    .forEach((entry) => push(entry, "本章相关"));
  source
    .filter((entry) => !output.has(entry.id))
    .sort(sortMemoriesByContext)
    .slice(0, 15)
    .forEach((entry) => push(entry, "近期"));
  return [...output.values()].slice(0, 36);
}

function enabledProjectSkills(project) {
  return (project?.skills || []).filter((skill) => skill?.enabled !== false);
}

function enabledStyleSkillPrompt(project, limit = 8000) {
  const content = enabledProjectSkills(project)
    .filter((skill) => ["style", "workflow", "custom"].includes(String(skill.type || "custom").toLowerCase()))
    .map((skill) => `【${skill.name || "未命名 Skill"}】\n${String(skill.prompt || skill.description || "").trim()}`)
    .filter(Boolean)
    .join("\n\n");
  return trimPromptText(content, limit);
}

async function downloadTextFile(filename, content, type = "application/json;charset=utf-8") {
  if (isDesktop()) {
    const extension = type.startsWith("text/markdown") ? "md" : "json";
    return saveTextFile(filename, content, extension);
  }
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return true;
}

function safeDownloadName(value, fallback = "wenling-novel") {
  const name = String(value || fallback).trim().replace(/[<>:"/\\|?*\x00-\x1F]+/g, "_").replace(/\s+/g, "_");
  return (name || fallback).slice(0, 80);
}

function dateStamp() {
  return new Date().toISOString().slice(0, 10).replaceAll("-", "");
}

function normalizeGenerationJob(job = {}) {
  const status = GENERATION_JOB_STATUS_LABEL[job.status] ? job.status : "waiting";
  return {
    id: String(job.id || uid("job")),
    projectId: String(job.projectId || job.project_id || ""),
    projectTitle: String(job.projectTitle || job.project_title || "未命名小说"),
    chapterId: String(job.chapterId || job.chapter_id || ""),
    chapterNumber: Number(job.chapterNumber || job.chapter_number || 0),
    chapterTitle: String(job.chapterTitle || job.chapter_title || ""),
    mode: String(job.mode || "chapter"),
    status: status === "running" ? "failed" : status,
    error: status === "running" ? "客户端重启或任务中断，已标记为失败，可手动重试。" : String(job.error || ""),
    retryCount: Number(job.retryCount || job.retry_count || 0),
    createdAt: job.createdAt || job.created_at || new Date().toISOString(),
    startedAt: job.startedAt || job.started_at || "",
    finishedAt: job.finishedAt || job.finished_at || "",
    updatedAt: job.updatedAt || job.updated_at || new Date().toISOString()
  };
}

function normalizeGenerationQueue(value = {}) {
  const concurrency = Math.min(2, Math.max(1, Number(value.concurrency || 1) || 1));
  return {
    schema: GENERATION_QUEUE_SCHEMA,
    concurrency,
    jobs: Array.isArray(value.jobs) ? value.jobs.map(normalizeGenerationJob).filter((job) => job.projectId && job.chapterId) : [],
    updatedAt: value.updatedAt || value.updated_at || new Date().toISOString()
  };
}

function generationQueueStats(queue, projectId = "") {
  const jobs = Array.isArray(queue?.jobs) ? queue.jobs : [];
  const scoped = projectId ? jobs.filter((job) => job.projectId === projectId) : jobs;
  return scoped.reduce((acc, job) => {
    acc.total += 1;
    acc[job.status] = (acc[job.status] || 0) + 1;
    return acc;
  }, { total: 0, waiting: 0, running: 0, done: 0, failed: 0, paused: 0, stopped: 0 });
}

function projectQueueStatus(queue, projectId) {
  const stats = generationQueueStats(queue, projectId);
  if (stats.running) return "running";
  if (stats.waiting) return "waiting";
  if (stats.failed) return "failed";
  if (stats.paused) return "paused";
  if (stats.done) return "done";
  if (stats.stopped) return "stopped";
  return "idle";
}

async function copyText(text) {
  await navigator.clipboard.writeText(text);
}

function projectBackupPayload(project) {
  return {
    schema: "wenling-ai-project-v1",
    exportedAt: new Date().toISOString(),
    project: {
      ...project,
      outline: normalizeOutline(project.outline),
      chapters: [...(project.chapters || [])].sort((a, b) => Number(a.number) - Number(b.number))
    }
  };
}

function buildMarkdown(project) {
  const outline = normalizeOutline(project.outline);
  const chapters = [...(project.chapters || [])].sort((a, b) => Number(a.number) - Number(b.number));
  return [
    `# ${project.title || "未命名小说"}`,
    "",
    "## 项目信息",
    "",
    `题材：${project.genre || ""}`,
    `风格：${project.style || ""}`,
    `卷数：${project.volumeCount || ""}`,
    `每卷章数：${project.chaptersPerVolume || ""}`,
    `章节目标字数：${project.targetWords || ""}`,
    "",
    "## 核心设定",
    "",
    project.premise || "",
    "",
    "## 预设内容",
    "",
    project.seedContent || "",
    "",
    "## 大纲",
    "",
    `### 简介\n\n${outline.synopsis || ""}`,
    `### 主线\n\n${outline.mainArc || ""}`,
    `### 阶段规划\n\n${outline.actPlan || ""}`,
    `### 章节计划\n\n${outline.chapterPlan || ""}`,
    `### 悬念与铺垫\n\n${outline.foreshadowPlan || ""}`,
    "",
    "## 剧情记忆",
    "",
    ...(project.memory || []).map((entry) => `- [${MEMORY_TYPE_LABEL[entry.type] || entry.type || "记忆"} / ${MEMORY_SCOPE_LABEL[entry.scope] || entry.scope || "近期"}] ${entry.name || "未命名"}（第${entry.chapter || "-"}章，${entry.meta || ""}）：${entry.summary || ""}`),
    "",
    "## 正文",
    "",
    ...chapters.flatMap((chapter) => [
      `### 第${chapter.number}章 ${chapter.title || ""}`,
      "",
      `目标：${chapter.goal || ""}`,
      "",
      `摘要：${chapter.summary || ""}`,
      "",
      chapter.content || "",
      ""
    ])
  ].join("\n");
}

function chapterPlanSections(chapterPlan = "") {
  const text = String(chapterPlan || "").replace(/\r\n/g, "\n").trim();
  if (!text) return [];
  const matches = [...text.matchAll(/^(?:#{1,6}\s*)?第\s*(\d+)\s*章\s*[：:、.\-]?\s*(.*?)\s*$/gm)];
  return matches.map((match, index) => {
    const number = Number(match[1]);
    const title = String(match[2] || "").replace(/[《》]/g, "").trim() || `第 ${number} 章`;
    const bodyStart = Number(match.index || 0) + match[0].length;
    const bodyEnd = index + 1 < matches.length ? Number(matches[index + 1].index || text.length) : text.length;
    const body = text.slice(bodyStart, bodyEnd).trim();
    const goalMatch = body.match(/(?:\*\*)?目标[：:](?:\*\*)?\s*([^\n]+)/);
    return {
      number,
      title,
      goal: String(goalMatch?.[1] || title).trim(),
      source: `${match[0]}${body ? `\n${body}` : ""}`.trim()
    };
  }).filter((entry) => Number.isInteger(entry.number) && entry.number > 0);
}

function parseChapterPlanEntries(chapterPlan = "") {
  const sections = chapterPlanSections(chapterPlan);
  if (sections.length) return sections;
  const lines = String(chapterPlan || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines.map((line, index) => {
    const number = index + 1;
    const [titlePart, ...goalParts] = line.split(/[：:]/);
    const title = titlePart?.replace(/[《》]/g, "").trim() || `第 ${number} 章`;
    const goal = goalParts.join("：").trim() || line;
    return { number, title, goal, source: line };
  });
}

function aiChapterBlueprints(raw, { existingNumbers, plannedNumbers, plannedTotal, limit }) {
  const source = Array.isArray(raw)
    ? raw
    : (Array.isArray(raw?.chapters) ? raw.chapters : (Array.isArray(raw?.chapterPlan) ? raw.chapterPlan : []));
  const usedNumbers = new Set();
  const output = [];
  for (const item of source) {
    if (!item || typeof item !== "object") continue;
    const numberText = String(item.number ?? item.chapter ?? item.chapterNumber ?? item.chapter_number ?? "");
    const number = Number((numberText.match(/\d+/) || [""])[0]);
    if (!Number.isInteger(number) || number < 1 || existingNumbers.has(number) || usedNumbers.has(number)) continue;
    if (plannedNumbers.size && !plannedNumbers.has(number)) continue;
    if (!plannedNumbers.size && plannedTotal > 0 && number > plannedTotal) continue;
    const title = String(item.title || item.name || item.chapterTitle || `第 ${number} 章`).replace(/[《》]/g, "").trim();
    const goal = String(item.goal || item.plot || item.summary || item.description || "承接本地章节计划推进剧情。").trim();
    const summary = String(item.summary || item.description || goal).trim();
    output.push({ number, title: title || `第 ${number} 章`, goal, summary });
    usedNumbers.add(number);
    if (output.length >= limit) break;
  }
  return output.sort((a, b) => a.number - b.number);
}

const NATURAL_CHAPTER_RULES = Object.freeze([
  "连续性优先于自然化：必须直接承接上一章尚未结束的动作、伤势、位置、道具和信息状态，不得为了换开场形式跳过承接。",
  "本章目标和本章摘要是硬约束；必须完整落实其中的关键事件、人物选择和章尾结果，不得删除、替换或调换因果顺序。",
  "只调整表达层：可以改变叙述切入点、句式、信息揭示节奏和人物表达，但不能新增会改变后续走向的规则、伤势、道具或关系。",
  "开场根据剧情选择动作余波、具体物件、异常结果、环境变化或人物冲突，不固定使用对话，也不机械重复上一章的开场结构。",
  "人物要有各自立场，可以迟疑、误判、争执或尝试失败；不要让主角总是立即给出唯一正确解释。",
  "减少连续的‘像、仿佛、如同’和整齐的‘异常出现→解释规则→立即解决→场景复原’闭环，但不要机械删除所有比喻。",
  "章尾必须保留下一章需要承接的未完成动作、人物状态、道具位置和伏笔，不要为了制造悬念凭空增加新异常。",
  "只输出可直接保存的中文小说正文，不要标题、提纲、说明、Markdown、JSON或自我评价。"
]);

const NATURALIZATION_REWRITE_RULES = Object.freeze([
  "这一步必须重写初稿，而不是只改几个形容词。保留初稿事件和因果，但重新组织段落、句子、动作衔接、信息出现顺序与人物说话方式。",
  "叙述必须贴着当前视角人物能看到、听到、摸到和误解到的内容推进；不要替人物提前总结规则、主题或正确答案。",
  "短段落可以保留，段落边界应跟随说话人、动作结果和注意力变化；不要为了制造电影感，把环境镜头和无后果的小动作逐拍陈列。",
  "人物对话服务于当下关系和行动，可以答非所问、停顿、打断、改口或隐藏信息；不要让所有人物轮流替作者解释设定。",
  "用与现场行动有关的具体物件、手上动作和生活反应承载信息，少用抽象判断、气氛总结和纯装饰性的感官描写。",
  "允许人物出现迟疑、误判、没做成的小动作和不完全反应，但这些细节不得改变章节计划中的关键事件。",
  "控制‘像、仿佛、如同、似乎、不是……而是……、没有……只有……、下一秒、就在这时、与此同时’的密度；不要成串使用，也不要机械全部删除。",
  "不要把异常写成整齐的展示流程：异常出现后可以先让人物处理眼前麻烦，再逐步形成判断；章尾保留真实状态，不做总结式收束。",
  "保留作品原有题材、时代、称谓和语言质感。不要为了显得口语化而加入不合人物身份的网络用语。",
  "成稿字数原则上保持在初稿的85%到115%。必须落实逐段诊断中的问题，不得只替换同义词或润色形容词。",
  "只输出自然化后的完整正文，不输出标题、修改说明、诊断过程或评价。"
]);

function orderedProjectChapters(project) {
  return [...(project?.chapters || [])].sort((a, b) => Number(a.number) - Number(b.number));
}

function chapterContext(project, chapter) {
  const chapters = orderedProjectChapters(project);
  const index = chapter ? chapters.findIndex((item) => item.id === chapter.id) : -1;
  return {
    previous: index > 0 ? chapters[index - 1] : null,
    next: index >= 0 && index < chapters.length - 1 ? chapters[index + 1] : null
  };
}

function chapterPlanSource(project, chapter) {
  if (!chapter) return "";
  const number = Number(chapter.number || 0);
  return chapterPlanSections(project?.outline?.chapterPlan || "")
    .find((entry) => Number(entry.number) === number)?.source || "";
}

function buildContinuityContract(project, chapter) {
  const { previous, next } = chapterContext(project, chapter);
  const memories = contextProjectMemories(project, chapter).slice(0, 30).map((entry) => ({
    id: entry.id,
    type: entry.type,
    name: entry.name,
    state: trimPromptText(entry.currentState || entry.summary, 420),
    sourceChapters: entry.sourceChapters || compactUnique([entry.chapter])
  }));
  return {
    novel: project.title || "未命名小说",
    genre: project.genre || "未设置题材",
    style: project.style || "未设置风格",
    styleReference: trimPromptText(project.seedContent, 1800),
    chapter: {
      number: Number(chapter?.number || 0),
      title: chapter?.title || "未命名章节",
      goal: trimPromptText(chapter?.goal, 1200),
      summary: trimPromptText(chapter?.summary, 1600),
      plan: trimPromptText(chapterPlanSource(project, chapter), 5000),
      lockedExistingEnding: trimPromptText(chapter?.content, 5000)
    },
    previous: previous ? {
      number: Number(previous.number || 0),
      title: previous.title || "未命名章节",
      summary: trimPromptText(previous.summary, 1200),
      opening: String(previous.content || "").trim().slice(0, 600),
      ending: trimPromptText(previous.content, 3200)
    } : null,
    next: next ? {
      number: Number(next.number || 0),
      title: next.title || "未命名章节",
      goal: trimPromptText(next.goal, 900),
      summary: trimPromptText(next.summary, 1200)
    } : null,
    memories
  };
}

function withChapterEndStateMemory(project, chapter, endStateSummary) {
  const summary = String(endStateSummary || "").trim();
  if (!summary || !chapter) return project;
  const memoryId = `chapter-end-state-${chapter.id}`;
  const existing = (project.memory || []).find((entry) => entry.id === memoryId);
  const entry = normalizeMemoryEntry({
    ...(existing || {}),
    id: memoryId,
    entityKey: `event:chapter-end-state-${chapter.number}`,
    type: "event",
    scope: "recent",
    importance: "normal",
    contextMode: "auto",
    selected: true,
    name: `第${chapter.number}章结束状态`,
    chapter: String(chapter.number || ""),
    sourceChapters: [String(chapter.number || "")],
    meta: "连续性审核",
    summary: summary.slice(0, 420),
    currentState: summary.slice(0, 420),
    updatedAt: new Date().toISOString()
  });
  return {
    ...project,
    memory: [entry, ...(project.memory || []).filter((item) => item.id !== memoryId)]
  };
}

function cleanGeneratedChapterText(value, chapter) {
  let text = String(value || "").trim()
    .replace(/^```(?:text|markdown)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const lines = text.split(/\r?\n/);
  const first = String(lines[0] || "").trim();
  const escapedTitle = String(chapter?.title || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (/^#{1,6}\s*/.test(first)
    || new RegExp(`^第\\s*${Number(chapter?.number || 0)}\\s*章(?:\\s*[：:]?\\s*${escapedTitle})?$`).test(first)) {
    text = lines.slice(1).join("\n").trim();
  }
  return text;
}

function localChapterValidation(text) {
  const content = String(text || "").trim();
  const issues = [];
  if (content.length < 300) issues.push("正文少于300字，无法形成完整章节。");
  if (/^(?:下面|以下)(?:是|为).{0,20}(?:正文|章节)/.test(content) || /作为(?:AI|人工智能)/i.test(content.slice(0, 300))) {
    issues.push("正文包含模型说明或回答前缀。");
  }
  if (/```|^#{1,6}\s/m.test(content)) issues.push("正文包含Markdown标记。");
  return { passed: issues.length === 0, issues, naturalnessRisks: [] };
}

function naturalizationRetentionIssues(draft, rewritten) {
  const draftText = String(draft || "").trim();
  const rewrittenText = String(rewritten || "").trim();
  const draftLength = draftText.length;
  const rewrittenLength = rewrittenText.length;
  if (!draftLength || !rewrittenLength) return [];
  const issues = [];
  const ratio = rewrittenLength / draftLength;
  if (ratio < 0.7) issues.push(`自然化稿只有初稿的${Math.round(ratio * 100)}%，可能删掉了必要情节。`);
  if (ratio > 1.35) issues.push(`自然化稿达到初稿的${Math.round(ratio * 100)}%，可能增加了计划外情节。`);

  const draftUnits = new Set(
    draftText.split(/(?<=[。！？!?])|\n+/).map((item) => item.replace(/\s+/g, "").trim()).filter((item) => item.length >= 12)
  );
  const rewrittenUnits = rewrittenText
    .split(/(?<=[。！？!?])|\n+/)
    .map((item) => item.replace(/\s+/g, "").trim())
    .filter((item) => item.length >= 12);
  const reusedLength = rewrittenUnits
    .filter((item) => draftUnits.has(item))
    .reduce((total, item) => total + item.length, 0);
  const reusedRatio = reusedLength / Math.max(1, rewrittenUnits.reduce((total, item) => total + item.length, 0));
  if (rewrittenUnits.length >= 8 && reusedRatio > 0.6) {
    issues.push(`自然化稿有${Math.round(reusedRatio * 100)}%的完整句段照搬初稿，没有形成有效重写。`);
  }
  return issues;
}

function normalizeAuditList(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) => typeof item === "string" ? { type: "continuity", severity: "error", evidence: item } : {
      type: String(item?.type || "continuity"),
      severity: String(item?.severity || "error").toLowerCase(),
      evidence: String(item?.evidence || item?.actual || item?.message || "").trim(),
      expected: String(item?.expected || "").trim(),
      actual: String(item?.actual || "").trim(),
      fix: String(item?.fix || item?.suggestion || "").trim()
    })
    .filter((item) => item.evidence || item.expected || item.actual);
}

function normalizeContinuityAudit(raw) {
  const conflicts = normalizeAuditList(raw?.conflicts || raw?.continuityConflicts);
  const missingGoals = normalizeAuditList(raw?.missingGoals || raw?.missingEvents);
  const summaryDeviations = normalizeAuditList(raw?.summaryDeviations || raw?.plotDeviations);
  const naturalnessRisks = normalizeAuditList(raw?.naturalnessRisks);
  const blocking = [...conflicts, ...missingGoals, ...summaryDeviations]
    .filter((item) => item.severity !== "warning" && item.severity !== "info");
  const passedValue = raw?.passed === true || String(raw?.passed || "").toLowerCase() === "true";
  return {
    passed: passedValue && blocking.length === 0,
    conflicts,
    missingGoals,
    summaryDeviations,
    naturalnessRisks,
    endStateSummary: String(raw?.endStateSummary || raw?.end_state_summary || "").trim()
  };
}

function normalizeNaturalnessCritique(raw) {
  const problems = normalizeAuditList(raw?.problems || raw?.issues || raw?.naturalnessRisks);
  return {
    overallRisk: String(raw?.overallRisk || raw?.risk || "high").toLowerCase(),
    problems,
    preserveFacts: (Array.isArray(raw?.preserveFacts) ? raw.preserveFacts : [])
      .map((item) => String(item || "").trim())
      .filter(Boolean),
    rewriteStrategy: String(raw?.rewriteStrategy || raw?.strategy || "").trim()
  };
}

function buildNaturalnessCritiquePrompt(project, chapter, draft) {
  const styleSkills = enabledStyleSkillPrompt(project);
  return [
    "你是中文长篇小说的表达诊断编辑。不要续写、不要改稿，只诊断下面初稿中反复出现的模板化表达。",
    "诊断目标不是追求华丽，而是找出让正文像模型批量生成的组织方式。每个问题必须引用初稿中的短句作为evidence。",
    "重点检查以下七类问题：",
    "1. 环境描写像摄影分镜或物件清单，细节没有影响人物行动。",
    "2. ‘人物看一眼、停一下、没有立即回答、视线落在、嘴角动了动’等通用微反应反复充当节拍器。",
    "3. 对话是一问一答的信息传送，所有人物都准确理解问题并及时递交下一条线索。",
    "4. 调查、发现、证人提示、回家验证、定时消息、章尾揭示组成过于顺滑的线索流水线。",
    "5. 叙述者替人物总结异常、规则、情绪或主题，人物几乎不误判、不白跑、不答非所问。",
    "6. 比喻、对称句、‘不是……而是……’和整齐递进被连续用来制造悬疑感。",
    "7. 章尾用孤立短句、数字逐行、突然短信或标准反转完成过分工整的钩子。",
    "系统性问题severity写error，偶发问题写warning。返回4到10个最具体的问题，不得只写抽象评价。",
    "同时列出改写时绝不能丢失的关键事件和章尾事实。",
    "只返回可被JSON.parse解析的JSON对象，不要Markdown或解释。",
    "",
    "本作品启用的风格 Skill（诊断必须逐条对照）：",
    styleSkills || "- 未启用风格 Skill",
    "",
    `小说：${project.title || "未命名小说"}`,
    `章节：第${chapter?.number || ""}章《${chapter?.title || "未命名"}》`,
    `本章目标：${trimPromptText(chapter?.goal, 1000) || "未填写"}`,
    `本章摘要：${trimPromptText(chapter?.summary, 1400) || "未填写"}`,
    "",
    "情节初稿：",
    String(draft || "").trim(),
    "",
    "返回结构：",
    JSON.stringify({
      overallRisk: "high | medium | low",
      problems: [{ type: "camera | reaction | dialogue | clue_chain | exposition | rhetoric | ending", severity: "error | warning", evidence: "初稿短引文", actual: "具体问题", fix: "可执行的改写方向" }],
      preserveFacts: ["必须保留的事件或状态"],
      rewriteStrategy: "不超过200字的整体改写策略"
    }, null, 2)
  ].join("\n");
}

function buildContinuityAuditPrompt(project, chapter, candidate) {
  const contract = buildContinuityContract(project, chapter);
  const styleSkills = enabledStyleSkillPrompt(project);
  return [
    "你是独立的长篇小说连续性审核员，不参与创作，也不能替候选正文辩护。",
    "请核对候选正文是否直接承接上一章、完整执行本章目标和本章摘要，并为下一章留下正确状态。",
    "只返回可被JSON.parse解析的JSON对象，不要Markdown、解释或代码块。",
    "每个问题必须引用候选正文中的短证据；没有正文证据时不得判定冲突。",
    "人物伤势、位置、持有道具、已知信息、规则触发顺序、事件因果和章尾状态属于硬连续性。",
    "自然化只能改变表达，不能改变事件；如果候选为了避免模板化而新增、删除或换序关键情节，必须判定失败。",
    "本章目标和本章摘要中的关键事件没有落实时，必须写入missingGoals或summaryDeviations。",
    "naturalnessRisks只记录系统性问题，例如开场跳过承接、连续比喻、人物一致充当解释工具、段落节拍整齐、规则解释过密、危机整齐闭环；普通文风偏好不要报错。",
    "同类模板表达在候选正文中反复出现并形成稳定节拍时，severity必须为error；偶发一次才使用warning。",
    "passed只有在硬连续性、目标和摘要全部通过时才能为true。",
    "",
    "本作品启用的风格 Skill（用于判断naturalnessRisks）：",
    styleSkills || "- 未启用风格 Skill",
    "",
    "连续性合同：",
    JSON.stringify(contract, null, 2),
    "",
    "候选正文：",
    String(candidate || "").trim(),
    "",
    "返回结构：",
    JSON.stringify({
      passed: true,
      conflicts: [{ type: "injury | location | item | knowledge | rule_order | causal_order | ending", severity: "error | warning", evidence: "正文短引文", expected: "应有状态", actual: "实际状态", fix: "修复方向" }],
      missingGoals: [{ type: "goal", severity: "error", evidence: "缺失说明", expected: "目标中的必要事件", actual: "正文实际情况", fix: "修复方向" }],
      summaryDeviations: [{ type: "summary", severity: "error", evidence: "正文短引文", expected: "摘要事件", actual: "偏离内容", fix: "修复方向" }],
      naturalnessRisks: [{ type: "opening | exposition | simile | closure", severity: "error | warning", evidence: "正文短引文", expected: "自然表达要求", actual: "当前问题", fix: "修复方向" }],
      endStateSummary: "不超过300字，概括本章结束时人物、伤势、位置、道具、规则和未完成动作"
    }, null, 2)
  ].join("\n");
}

function buildNaturalizationPrompt(project, chapter, draft, critique) {
  const contract = buildContinuityContract(project, chapter);
  const styleSkills = enabledStyleSkillPrompt(project);
  return [
    "你是中文长篇小说的终稿编辑。请把下面的情节初稿强制重写为可以直接保存的自然化正文。",
    "这不是续写，也不是点评。你必须保留初稿已经发生的关键事件、先后因果、人物选择、伤势、位置、道具归属、已知信息和章尾状态。",
    "本章目标、本章摘要和连续性合同是硬约束；表达可以重写，事实不得改写。不要凭空增加反转、规则、人物、伤势、道具或新悬念。",
    "如果初稿与连续性合同冲突，以连续性合同为准；如果初稿缺少目标或摘要中的必要事件，在不改变因果顺序的前提下补齐。",
    "不要复述这些要求，只输出重写后的完整中文小说正文。",
    "逐段诊断中severity为error的问题必须全部处理；不要保留被引用句子的原结构后只替换同义词。",
    "写成连载小说正在发生的一场事，不要写成摄影分镜、悬疑宣传样章或一条环环相扣的谜题演示。",
    "校准示例只说明方法：机械写法‘雨水沿窗玻璃缓慢滑落，他没有立即回答，视线落在档案袋上。’可改为‘他把档案袋翻了个面，塑料壳粘着桌上的水。袖口蹭了两下，没蹭干净。你再说一遍，哪一年？’不要复制示例中的人物和物件。",
    "",
    "终稿重写规则：",
    ...NATURALIZATION_REWRITE_RULES.map((rule, index) => `${index + 1}. ${rule}`),
    "",
    "本作品启用的风格 Skill（在不违反连续性合同的前提下优先执行）：",
    styleSkills || "- 未启用风格 Skill",
    "",
    "连续性合同：",
    JSON.stringify(contract, null, 2),
    "",
    "逐段模板化诊断：",
    JSON.stringify(critique, null, 2),
    "",
    "需要重写的情节初稿：",
    String(draft || "").trim()
  ].join("\n");
}

function buildContinuityRepairPrompt(project, chapter, generatedSegment, audit, localIssues = []) {
  const contract = buildContinuityContract(project, chapter);
  const styleSkills = enabledStyleSkillPrompt(project);
  return [
    "你是中文长篇小说修订作者。下面候选片段未通过连续性审核，请只修订候选片段并输出可直接替换它的正文。",
    "不得修改锁定的既有正文，不得解释、不要标题、不要Markdown。",
    "必须修复全部硬冲突，完整执行本章目标和摘要；自然化只能改表达，不能新增、删除或调换关键事件。",
    "",
    "自然化规则：",
    ...NATURAL_CHAPTER_RULES.map((rule, index) => `${index + 1}. ${rule}`),
    "",
    "本作品启用的风格 Skill（修复后仍须遵守）：",
    styleSkills || "- 未启用风格 Skill",
    "",
    "连续性合同：",
    JSON.stringify(contract, null, 2),
    "",
    "本地硬检查问题：",
    localIssues.length ? localIssues.map((item) => `- ${item}`).join("\n") : "- 无",
    "",
    "独立审核结果：",
    JSON.stringify(audit, null, 2),
    "",
    "需要替换的候选片段：",
    String(generatedSegment || "").trim()
  ].join("\n");
}

function buildContextPrompt(project, chapter, instruction = "") {
  const outline = normalizeOutline(project.outline);
  const memory = contextProjectMemories(project, chapter)
    .map((entry) => `- [${entry.contextReason} / ${MEMORY_TYPE_LABEL[entry.type] || "记忆"} / ${MEMORY_SCOPE_LABEL[entry.scope] || "近期"}] ${entry.name || "未命名"}：${entry.meta ? `${entry.meta}；` : ""}${trimPromptText(entry.summary, 520)}`)
    .join("\n");
  const skills = enabledProjectSkills(project)
    .map((skill) => `- ${skill.name || "未命名 Skill"}：${trimPromptText(skill.prompt || skill.description, 2200)}`)
    .join("\n");
  const { previous, next } = chapterContext(project, chapter);
  const currentPlan = chapterPlanSource(project, chapter);

  return [
    "你是中文长篇小说的情节执笔作者。请严格继承当前作品的大纲、章节目标、章节摘要、剧情记忆和启用 Skill。",
    "这一遍先写完整、可核对的情节初稿：保证事件、因果和章尾状态正确，不要写作说明、不要 Markdown 标题。后续会有独立终稿编辑重写表达。",
    "",
    `小说：${project.title || "未命名小说"}`,
    `题材：${project.genre || "未设置"}`,
    `风格：${project.style || "未设置"}`,
    `章节目标字数：${project.targetWords || "未设置"}`,
    `核心设定：${trimPromptText(project.premise, 1800) || "未填写"}`,
    `预设内容：${trimPromptText(project.seedContent, 1800) || "未填写"}`,
    "",
    "大纲：",
    `简介：${trimPromptText(outline.synopsis, 900) || "未填写"}`,
    `主线：${trimPromptText(outline.mainArc, 1400) || "未填写"}`,
    `阶段规划：${trimPromptText(outline.actPlan, 1400) || "未填写"}`,
    `全书章节计划摘录：${trimPromptText(outline.chapterPlan, 1800) || "未填写"}`,
    `本章完整计划：${trimPromptText(currentPlan, 5000) || "未填写"}`,
    `伏笔与回收：${trimPromptText(outline.foreshadowPlan, 1200) || "未填写"}`,
    "",
    "启用 Skill：",
    skills || "- 暂无",
    "",
    "已选剧情记忆：",
    memory || "- 暂无",
    "",
    previous ? `上一章摘要：第 ${previous.number} 章《${previous.title || "未命名"}》：${trimPromptText(previous.summary, 1400) || "未填写"}` : "上一章摘要：无",
    previous ? `上一章结尾原文（必须直接承接）：\n${trimPromptText(previous.content, 3200) || "上一章正文为空"}` : "上一章结尾原文：无",
    previous ? `上一章开头参考（只用于避免机械重复开场）：\n${String(previous.content || "").trim().slice(0, 600) || "无"}` : "",
    chapter ? `当前章节：第 ${chapter.number} 章《${chapter.title || "未命名"}》` : "当前章节：未选择",
    chapter ? `本章目标：${trimPromptText(chapter.goal, 1000) || "未填写"}` : "",
    chapter ? `本章摘要：${trimPromptText(chapter.summary, 1000) || "未填写"}` : "",
    next ? `下一章承接要求：第 ${next.number} 章《${next.title || "未命名"}》；目标：${trimPromptText(next.goal, 700) || "未填写"}；摘要：${trimPromptText(next.summary, 900) || "未填写"}` : "下一章承接要求：本书暂未创建下一章骨架。",
    chapter ? `当前正文末段：\n${trimPromptText(chapter.content, 6500) || "尚未开始"}` : "",
    "",
    "情节初稿硬规则：",
    ...NATURAL_CHAPTER_RULES.slice(0, 3).map((rule, index) => `${index + 1}. ${rule}`),
    `4. 正文字数尽量接近章节目标字数${project.targetWords ? `（约${project.targetWords}字）` : ""}，不得用提纲、概述或跳叙代替关键场景。`,
    "5. 只输出情节初稿正文，不输出标题、分析或自我评价。",
    "",
    `本次任务：${instruction || "续写当前章节，推动本章目标，保持文风和连续性。"}`
  ].filter(Boolean).join("\n");
}

function localExtractMemories(content, chapter) {
  const text = String(content || "").trim();
  if (!text) return [];
  const sentences = text
    .split(/(?<=[。！？!?])\s*/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 12);
  const candidates = sentences.filter((line) => /(答应|承诺|发现|拿出|交给|失踪|死亡|受伤|秘密|线索|钥匙|刀|信|账本|地点|村|城|桥|门|旧|血|雾|铃)/.test(line));
  return candidates.slice(0, 6).map((line, index) => ({
    id: uid("memory"),
    type: /刀|钥匙|信|账本|铃|物|药|剑/.test(line) ? "item" : /村|城|桥|门|宅|院|山|楼/.test(line) ? "location" : "event",
    scope: /承诺|秘密|线索|旧|失踪|死亡|伏笔/.test(line) ? "core" : "recent",
    name: `${chapter?.title || `第 ${chapter?.number || ""} 章`}线索 ${index + 1}`,
    chapter: String(chapter?.number || ""),
    meta: "本地提取",
    summary: trimPromptText(line, 220),
    selected: true
  }));
}

function buildMemoryExtractionPrompt(project, chapter) {
  const memorySkill = enabledProjectSkills(project).find((skill) => skill.id === "skill-memory-extraction")
    || DEFAULT_SKILLS.find((skill) => skill.id === "skill-memory-extraction");
  const existingText = (project.memory || []).length
    ? (project.memory || [])
      .slice(0, 30)
      .map((entry) => `- id=${entry.id} | [${MEMORY_TYPE_LABEL[entry.type] || entry.type || "记忆"} / ${MEMORY_SCOPE_LABEL[entry.scope] || "近期"} / ${MEMORY_IMPORTANCE_LABEL[entry.importance] || "普通"}] ${entry.name || "未命名"}（第${entry.chapter || "-"}章，${entry.meta || "无状态"}）：${trimPromptText(entry.summary, 260)}`)
      .join("\n")
    : "- 暂无已有记忆。";

  return [
    "你是长篇小说的连续性记忆管理员。你的任务是从单章正文中提取后续写作必须继承的结构化记忆。",
    "必须输出可解析 JSON，不要 Markdown、解释或额外说明。",
    "",
    "章节记忆提取 Skill：",
    memorySkill?.prompt || "只从当前章节正文中提取已经发生或明确出现的事实，不补写、不脑补。",
    "",
    "小说资料：",
    `标题：${project.title || "未命名小说"}`,
    `题材：${project.genre || "未设置"}`,
    `风格：${project.style || "未设置"}`,
    `核心设定：${trimPromptText(project.premise, 900) || "未设置"}`,
    "",
    "当前章节：",
    `第${chapter.number}章《${chapter.title || "未命名章节"}》`,
    `章节目标：${trimPromptText(chapter.goal, 700) || "未填写"}`,
    `章节摘要：${trimPromptText(chapter.summary, 700) || "未填写"}`,
    "",
    "已有记忆：",
    existingText,
    "",
    "当前章节正文：",
    trimPromptText(chapter.content, 12000),
    "",
    "提取规则：",
    "1. 只提取正文中明确出现或明确发生的事实，不要根据常识补全。",
    "2. 类型只能使用 character、ally、item、event、location。",
    "3. action 只能使用 create、update、merge、ignore。",
    "4. 如果新事实属于已有角色、道具、地点、长期关系或伏笔，优先 update 对应已有记忆 id，而不是新建重复项。",
    "5. 如果多条已有记忆应该合并为一条，使用 merge，并在 targetIds 中写入要合并的已有记忆 id。",
    "6. name 要短，能作为下一章选择项；summary 要写清状态、归属、关系或后续约束。",
    "7. 道具必须说明归属/状态/用途；人物必须说明身份/关系/新状态；事件必须说明结果；地点必须说明规则或异常。",
    "8. 不要提取普通氛围、临时动作、无后续价值的句子；这类内容用 ignore 并写 reason。",
    "9. 最多输出 12 条，优先角色、道具、关键事件、地点规则和伏笔线索。",
    "",
    "请只输出这个 JSON 数组：",
    JSON.stringify([{
      action: "create | update | merge | ignore",
      targetIds: ["已有记忆 id，可为空"],
      type: "character | ally | item | event | location",
      scope: "core | recent | archive",
      importance: "critical | normal | temporary | low",
      name: "记忆名",
      meta: "短状态，例如：主角持有 / 本章登场 / 地点规则 / 剧情事实",
      summary: `第${chapter.number}章发生的事实，以及后续写作必须继承的约束`,
      reason: "为什么这样处理"
    }], null, 2)
  ].join("\n");
}

function normalizeDraftAction(action, targetIds = []) {
  const normalized = String(action || "").trim().toLowerCase();
  if (normalized === "ignore") return "ignore";
  if (normalized === "merge") return targetIds.length > 1 ? "merge" : (targetIds.length === 1 ? "update" : "create");
  if (normalized === "update") return targetIds.length ? "update" : "create";
  return "create";
}

function normalizeDraftTargetIds(item = {}, existingMemory = []) {
  const raw = item.targetIds || item.target_ids || item.memoryIds || item.memory_ids || item.targetId || item.target_id || [];
  const list = Array.isArray(raw) ? raw : [raw];
  const validIds = new Set((existingMemory || []).map((entry) => entry.id));
  return compactUnique(list).filter((id) => validIds.has(id));
}

function normalizeExtractedMemoryDraft(item, chapter, existingMemory = []) {
  const targetIds = normalizeDraftTargetIds(item, existingMemory);
  const action = normalizeDraftAction(item?.action, targetIds);
  const type = normalizeMemoryType(item?.type);
  const name = String(item?.name || "")
    .replace(/[“”"'，。！？；：、\s]/g, "")
    .trim()
    .slice(0, 24);
  const reason = String(item?.reason || item?.rationale || "").trim();
  const summary = String(item?.summary || item?.currentState || item?.current_state || (action === "ignore" ? reason : "")).trim();
  if (!name && action !== "ignore") return null;
  if (!summary) return null;
  return normalizeMemoryEntry({
    id: uid("memory-draft"),
    action,
    targetIds,
    reason,
    type,
    name: name || "无需入库",
    chapter: String(chapter?.number || ""),
    meta: String(item?.meta || MEMORY_TYPE_LABEL[type] || "剧情事实").trim().slice(0, 36),
    summary: summary.slice(0, 360),
    scope: normalizeMemoryScope(item?.scope) || inferMemoryScope({ type, name, meta: item?.meta, summary }),
    importance: normalizeMemoryImportance(item?.importance, { type, name, meta: item?.meta, summary }),
    contextMode: action === "ignore" ? "off" : "auto",
    selected: action !== "ignore",
    updatedAt: new Date().toISOString()
  });
}

function parseMemoryExtractionResponse(text, chapter, existingMemory = []) {
  const parsed = parseJsonFromAiText(text);
  const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.memories) ? parsed.memories : [parsed]);
  const seen = new Set();
  return list
    .map((item) => normalizeExtractedMemoryDraft(item, chapter, existingMemory))
    .filter(Boolean)
    .filter((item) => {
      const key = `${item.action}:${item.targetIds?.join(",") || ""}:${item.type}:${item.name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 12);
}

function applyMemoryDrafts(memory, drafts) {
  const nextMemory = (memory || []).map((entry) => ({ ...entry }));
  let created = 0;
  let updated = 0;
  let merged = 0;
  let ignored = 0;
  drafts.forEach((draft) => {
    if (draft.action === "ignore") {
      ignored += 1;
      return;
    }
    const entry = prepareMemoryEntry(draft);
    if (!entry) return;
    const targetIds = new Set(draft.targetIds || []);
    const targets = nextMemory.filter((memoryEntry) => targetIds.has(memoryEntry.id));
    if (draft.action === "merge" && targets.length > 1) {
      const mergedEntry = mergeMemoryEntries([entry, ...targets]);
      for (let index = nextMemory.length - 1; index >= 0; index -= 1) {
        if (targetIds.has(nextMemory[index].id)) nextMemory.splice(index, 1);
      }
      nextMemory.unshift(mergedEntry);
      merged += 1;
      return;
    }
    const target = targets[0] || nextMemory.find((memoryEntry) => preparedMemoryKey(memoryEntry) === preparedMemoryKey(entry));
    if (target) {
      mergePreparedMemoryEntry(target, entry);
      updated += 1;
      return;
    }
    nextMemory.unshift(entry);
    created += 1;
  });
  return { memory: nextMemory.sort(sortMemoriesByContext), created, updated, merged, ignored };
}

function compactUnique(values) {
  const seen = new Set();
  return values
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .filter((value) => {
      const key = value.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function normalizeMemoryKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function memoryChapterValue(entry) {
  const parsed = Number.parseInt(String(entry?.chapter || "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeMemoryType(type) {
  const normalized = String(type || "").trim().toLowerCase();
  if (MEMORY_TYPE_LABEL[normalized]) return normalized;
  if (/角色|主角/.test(type)) return "character";
  if (/配角|人物|盟友|反派/.test(type)) return "ally";
  if (/道具|物品|武器|线索/.test(type)) return "item";
  if (/地点|场景|位置/.test(type)) return "location";
  return "event";
}

function normalizeMemoryScope(scope) {
  return MEMORY_SCOPE_LABEL[scope] ? scope : "";
}

function inferMemoryScope(entry = {}) {
  const current = normalizeMemoryScope(entry.scope);
  if (current) return current;
  const type = normalizeMemoryType(entry.type);
  const text = `${entry.name || ""} ${entry.meta || ""} ${entry.summary || ""}`;
  if (/(核心|长期|主线|世界规则|地点规则|规则|持有|归属|伤势|承诺|伏笔|未解决|不可回头|后续必须)/.test(text)) return "core";
  if (type === "character" || type === "item") return "core";
  return "recent";
}

function sortMemoriesByContext(a, b) {
  const scopeDiff = MEMORY_SCOPE_ORDER.indexOf(inferMemoryScope(a)) - MEMORY_SCOPE_ORDER.indexOf(inferMemoryScope(b));
  if (scopeDiff) return scopeDiff;
  const chapterDiff = memoryChapterValue(b) - memoryChapterValue(a);
  if (chapterDiff) return chapterDiff;
  return String(b.id || "").localeCompare(String(a.id || ""));
}

function prepareMemoryEntry(item, fallbackChapter = "") {
  const type = normalizeMemoryType(item?.type);
  const name = String(item?.name || "")
    .replace(/[“”"'，。！？；：、\s]/g, "")
    .trim()
    .slice(0, 24);
  const summary = String(item?.summary || "").trim().slice(0, 360);
  if (!name || !summary) return null;
  const entry = normalizeMemoryEntry({
    ...item,
    id: item.id || uid("memory"),
    type,
    name,
    chapter: String(item.chapter || fallbackChapter || ""),
    meta: String(item.meta || MEMORY_TYPE_LABEL[type] || "剧情事实").trim().slice(0, 36),
    summary,
    scope: inferMemoryScope({ ...item, type, name, summary }),
    selected: item.selected !== false,
    updatedAt: item.updatedAt || new Date().toISOString()
  });
  return entry;
}

function preparedMemoryKey(entry) {
  return `${normalizeMemoryType(entry.type)}:${String(entry.name || "").toLowerCase()}`;
}

function choosePreparedMemoryScope(a, b) {
  const first = inferMemoryScope({ scope: a });
  const second = inferMemoryScope({ scope: b });
  return MEMORY_SCOPE_ORDER.indexOf(first) <= MEMORY_SCOPE_ORDER.indexOf(second) ? first : second;
}

function mergeMemoryText(existing = "", incoming = "", maxLength = 420) {
  const left = String(existing || "").trim();
  const right = String(incoming || "").trim();
  if (!left) return right.slice(0, maxLength);
  if (!right || left.includes(right)) return left.slice(0, maxLength);
  if (right.includes(left)) return right.slice(0, maxLength);
  return `${left}；${right}`.slice(0, maxLength);
}

function mergePreparedMemoryEntry(target, incoming) {
  const targetChapter = memoryChapterValue(target);
  const incomingChapter = memoryChapterValue(incoming);
  if (incomingChapter >= targetChapter) target.chapter = incoming.chapter || target.chapter;
  target.meta = mergeMemoryText(target.meta, incoming.meta, 64);
  target.summary = mergeMemoryText(target.summary, incoming.summary, 420);
  target.scope = choosePreparedMemoryScope(target.scope, incoming.scope);
  target.selected = target.scope !== "archive" && (target.selected || incoming.selected);
  target.importance = chooseMemoryImportance([target, incoming]);
  target.contextMode = target.selected ? "auto" : "off";
  target.currentState = target.summary;
  target.sourceChapters = compactUnique([...(target.sourceChapters || []), ...(incoming.sourceChapters || []), target.chapter, incoming.chapter]);
  target.timeline = [
    ...(Array.isArray(target.timeline) ? target.timeline : []),
    ...(Array.isArray(incoming.timeline) ? incoming.timeline : [])
  ];
  target.updatedAt = new Date().toISOString();
  return target;
}

function optimizeMemoryEntriesLikeWeb(memory) {
  const source = [...(memory || [])]
    .map((entry) => prepareMemoryEntry(entry))
    .filter(Boolean)
    .sort(sortMemoriesByContext);
  const merged = [];
  let mergedCount = 0;

  source.forEach((entry) => {
    const target = merged.find((item) => preparedMemoryKey(item) === preparedMemoryKey(entry));
    if (target) {
      mergePreparedMemoryEntry(target, entry);
      mergedCount += 1;
    } else {
      merged.push(entry);
    }
  });

  const latestChapter = Math.max(0, ...merged.map(memoryChapterValue));
  let archivedCount = 0;
  let activeRecentCount = 0;
  merged.forEach((entry) => {
    const important = /(核心|长期|主线|世界规则|地点规则|规则|持有|归属|伤势|承诺|伏笔|未解决|不可回头|后续必须)/.test(`${entry.name} ${entry.meta} ${entry.summary}`);
    if (entry.scope !== "core" && entry.type === "event" && latestChapter - memoryChapterValue(entry) > 10 && !important) {
      entry.scope = "archive";
      entry.selected = false;
      archivedCount += 1;
      return;
    }
    if (entry.scope !== "core" && entry.scope !== "archive") {
      activeRecentCount += 1;
      if (activeRecentCount > 60 && entry.type === "event") {
        entry.scope = "archive";
        entry.selected = false;
        archivedCount += 1;
      }
    }
  });

  const nextMemory = merged.sort(sortMemoriesByContext);
  return {
    memory: nextMemory,
    total: nextMemory.length,
    merged: mergedCount,
    archived: archivedCount,
    core: nextMemory.filter((entry) => entry.scope === "core").length,
    recent: nextMemory.filter((entry) => entry.scope === "recent").length
  };
}

function memoryAnalysisKey(entry) {
  const nameKey = normalizeMemoryKey(entry?.name);
  if (nameKey.length >= 2) return `name:${nameKey}`;
  const summaryKey = normalizeMemoryKey(entry?.summary).slice(0, 36);
  return summaryKey.length >= 8 ? `summary:${summaryKey}` : "";
}

function chooseMemoryType(entries) {
  const counts = entries.reduce((acc, entry) => {
    const type = entry.type || "event";
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || "event";
}

function chooseMemoryScope(entries) {
  return [...entries]
    .map((entry) => entry.scope || "recent")
    .sort((a, b) => MEMORY_SCOPE_ORDER.indexOf(a) - MEMORY_SCOPE_ORDER.indexOf(b))[0] || "recent";
}

function chooseMemoryImportance(entries) {
  return [...entries]
    .map((entry) => normalizeMemoryImportance(entry.importance, entry))
    .sort((a, b) => MEMORY_IMPORTANCE_ORDER.indexOf(a) - MEMORY_IMPORTANCE_ORDER.indexOf(b))[0] || "normal";
}

function mergeMemoryEntries(entries) {
  const ordered = [...entries].filter(Boolean);
  const first = ordered[0] || {};
  const chapters = compactUnique(ordered.map((entry) => entry.chapter));
  const metas = compactUnique(ordered.map((entry) => entry.meta));
  const summaries = compactUnique(ordered.map((entry) => trimPromptText(entry.summary, 700)));
  const timeline = ordered.flatMap((entry) => Array.isArray(entry.timeline) && entry.timeline.length
    ? entry.timeline
    : [{
      id: `${entry.id || uid("memory")}-timeline-0`,
      chapter: String(entry.chapter || ""),
      fact: trimPromptText(entry.summary, 260),
      createdAt: entry.updatedAt || ""
    }]).filter((item) => item.fact);
  return normalizeMemoryEntry({
    id: uid("memory"),
    type: chooseMemoryType(ordered),
    scope: chooseMemoryScope(ordered),
    importance: chooseMemoryImportance(ordered),
    name: compactUnique(ordered.map((entry) => entry.name))[0] || first.name || "合并记忆",
    chapter: chapters.join(" / "),
    meta: metas.join(" / "),
    summary: summaries.join("\n"),
    selected: ordered.some((entry) => entry.selected !== false),
    currentState: summaries[summaries.length - 1] || first.currentState || "",
    sourceChapters: compactUnique(ordered.flatMap((entry) => entry.sourceChapters || entry.chapter || [])),
    timeline,
    stage: compactUnique(ordered.map((entry) => entry.stage))[0] || "",
    updatedAt: new Date().toISOString()
  });
}

function analyzeMemoryEntries(memory) {
  const list = Array.isArray(memory) ? memory : [];
  const keyed = new Map();
  const typeCounts = {};
  const scopeCounts = {};
  const missingSummary = [];
  const missingName = [];
  const archivedSelected = [];

  list.forEach((entry) => {
    const type = entry.type || "event";
    const scope = entry.scope || "recent";
    typeCounts[type] = (typeCounts[type] || 0) + 1;
    scopeCounts[scope] = (scopeCounts[scope] || 0) + 1;
    if (!String(entry.summary || "").trim()) missingSummary.push(entry.id);
    if (!String(entry.name || "").trim()) missingName.push(entry.id);
    if (scope === "archive" && entry.selected !== false && entry.contextMode !== "off") archivedSelected.push(entry.id);

    const key = memoryAnalysisKey(entry);
    if (!key) return;
    if (!keyed.has(key)) keyed.set(key, []);
    keyed.get(key).push(entry);
  });

  const duplicateGroups = [...keyed.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({
      ids: group.map((entry) => entry.id),
      name: group.find((entry) => entry.name)?.name || "相似记忆",
      count: group.length,
      chapters: compactUnique(group.map((entry) => entry.chapter)).join(" / "),
      sample: group.find((entry) => entry.summary)?.summary || ""
    }));

  return {
    total: list.length,
    selected: list.filter((entry) => entry.selected !== false && entry.contextMode !== "off" && entry.scope !== "archive").length,
    duplicateGroups,
    missingSummary,
    missingName,
    archivedSelected,
    typeCounts,
    scopeCounts
  };
}

function parseJsonFromAiText(text) {
  const raw = String(text || "").trim();
  const clean = raw
    .replace(/^\uFEFF/, "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const candidates = [];
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  candidates.push(clean);
  try {
    const unwrapped = JSON.parse(clean);
    if (typeof unwrapped === "string") candidates.push(unwrapped.trim());
    if (unwrapped && typeof unwrapped === "object") return unwrapped;
  } catch {
    // Continue with object extraction below.
  }

  const firstBrace = clean.indexOf("{");
  const lastBrace = clean.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(clean.slice(firstBrace, lastBrace + 1));
  }

  let lastError = null;
  for (const candidate of compactUnique(candidates)) {
    try {
      return JSON.parse(candidate);
    } catch (error) {
      lastError = error;
    }
    try {
      return JSON.parse(candidate.replace(/,\s*([}\]])/g, "$1"));
    } catch (error) {
      lastError = error;
    }
  }
  const sample = trimPromptText(raw, 500) || "空内容";
  throw new Error(`AI 返回内容无法解析为 JSON。返回片段：${sample}${lastError ? `；解析错误：${lastError.message}` : ""}`);
}

function normalizeAiMemoryAnalysis(raw, memory) {
  const memoryIds = new Set((memory || []).map((entry) => entry.id));
  const normalizeIds = (ids) => compactUnique(Array.isArray(ids) ? ids : [])
    .filter((id) => memoryIds.has(id));
  const mergeSuggestions = (Array.isArray(raw?.mergeSuggestions) ? raw.mergeSuggestions : [])
    .map((suggestion, index) => {
      const sourceIds = normalizeIds(suggestion.sourceIds || suggestion.ids || suggestion.memoryIds);
      return {
        id: suggestion.id || `ai-merge-${index}`,
        title: String(suggestion.title || suggestion.name || "合并相似记忆").trim(),
        reason: String(suggestion.reason || suggestion.description || "").trim(),
        sourceIds,
        merged: {
          type: MEMORY_TYPE_ORDER.includes(suggestion.merged?.type) ? suggestion.merged.type : undefined,
          scope: MEMORY_SCOPE_ORDER.includes(suggestion.merged?.scope) ? suggestion.merged.scope : undefined,
          name: String(suggestion.merged?.name || "").trim(),
          chapter: String(suggestion.merged?.chapter || "").trim(),
          meta: String(suggestion.merged?.meta || "").trim(),
          summary: String(suggestion.merged?.summary || "").trim(),
          selected: suggestion.merged?.selected !== false
        }
      };
    })
    .filter((suggestion) => suggestion.sourceIds.length >= 2);

  const archiveSuggestions = (Array.isArray(raw?.archiveSuggestions) ? raw.archiveSuggestions : [])
    .map((suggestion, index) => ({
      id: suggestion.id || `ai-archive-${index}`,
      memoryId: normalizeIds([suggestion.memoryId || suggestion.id || suggestion.sourceId])[0],
      reason: String(suggestion.reason || "").trim()
    }))
    .filter((suggestion) => suggestion.memoryId);

  const contextSuggestions = (Array.isArray(raw?.contextSuggestions) ? raw.contextSuggestions : [])
    .map((suggestion, index) => ({
      id: suggestion.id || `ai-context-${index}`,
      memoryId: normalizeIds([suggestion.memoryId || suggestion.id || suggestion.sourceId])[0],
      selected: suggestion.selected !== false,
      reason: String(suggestion.reason || "").trim()
    }))
    .filter((suggestion) => suggestion.memoryId);

  const conflicts = (Array.isArray(raw?.conflicts) ? raw.conflicts : [])
    .map((conflict, index) => ({
      id: conflict.id || `ai-conflict-${index}`,
      title: String(conflict.title || "记忆冲突").trim(),
      memoryIds: normalizeIds(conflict.memoryIds || conflict.ids || conflict.sourceIds),
      reason: String(conflict.reason || conflict.description || "").trim()
    }))
    .filter((conflict) => conflict.memoryIds.length || conflict.reason);

  return {
    summary: String(raw?.summary || "").trim(),
    mergeSuggestions,
    archiveSuggestions,
    contextSuggestions,
    conflicts
  };
}

function buildMemoryAnalysisPrompt(project, memory) {
  const outline = normalizeOutline(project?.outline);
  const payload = {
    project: {
      title: project?.title || "",
      genre: project?.genre || "",
      style: project?.style || "",
      premise: trimPromptText(project?.premise, 1400),
      outline: {
        synopsis: trimPromptText(outline.synopsis, 600),
        mainArc: trimPromptText(outline.mainArc, 800),
        foreshadowPlan: trimPromptText(outline.foreshadowPlan, 700)
      }
    },
    memories: (memory || []).slice(0, 150).map((entry) => ({
      id: entry.id,
      type: entry.type || "event",
      scope: entry.scope || "recent",
      name: entry.name || "",
      chapter: entry.chapter || "",
      meta: entry.meta || "",
      selected: entry.selected !== false,
      summary: trimPromptText(entry.summary, 700)
    }))
  };
  const outputShape = {
    summary: "一句话总结记忆库健康状态",
    mergeSuggestions: [{
      id: "merge-1",
      title: "建议名称",
      reason: "为什么应该合并",
      sourceIds: ["memory-id-1", "memory-id-2"],
      merged: { type: "character", scope: "core", name: "合并后名称", chapter: "来源章节", meta: "身份/状态/归属", summary: "合并后的可复用摘要", selected: true }
    }],
    archiveSuggestions: [{ id: "archive-1", memoryId: "memory-id", reason: "为什么建议归档" }],
    contextSuggestions: [{ id: "context-1", memoryId: "memory-id", selected: true, reason: "为什么进入或退出上下文" }],
    conflicts: [{ id: "conflict-1", title: "冲突标题", memoryIds: ["memory-id-1", "memory-id-2"], reason: "冲突说明和人工处理建议" }]
  };
  return [
    "你是长篇小说创作软件的剧情记忆库分析器。请分析用户的记忆库，找出可合并的重复/相似记忆、冲突记忆、应归档记忆，以及哪些记忆应进入后续生成上下文。",
    "重要规则：",
    "1. 只返回一段可被 JSON.parse 解析的 JSON 字符串或 JSON 对象，不要 Markdown，不要解释，不要代码块。",
    "2. 不要直接删除记忆，只能提出建议。",
    "3. sourceIds / memoryId 必须使用输入 memories 里的原始 id。",
    "4. 合并建议要给出 merged 对象，merged.summary 必须把后续写作需要遵守的约束整理清楚。",
    "5. selected 表示这条记忆是否建议进入后续生成上下文；归档记忆通常 selected=false。",
    "6. type 只能是 character, ally, item, event, location；scope 只能是 core, recent, archive。",
    "7. 如果没有任何建议，也必须返回合法 JSON，数组用 []，不要返回“暂无建议”等自然语言。",
    "",
    "返回数据结构必须严格等于下面这些字段：",
    JSON.stringify(outputShape, null, 2),
    "",
    "待分析资料：",
    JSON.stringify(payload, null, 2)
  ].join("\n");
}


function buildContinuationPrompt(project, chapter, instruction) {
  const outline = project.outline || {};
  const memory = (project.memory || [])
    .filter((entry) => entry?.selected !== false && (entry?.name || entry?.summary))
    .slice(-12)
    .map((entry) => `- ${entry.name || "未命名"}：${trimPromptText(entry.summary, 480)}`)
    .join("\n");
  return [
    "你是一位中文长篇小说作者。请延续当前章节正文，保持人物、叙事视角、时间线和语言风格一致。",
    "只输出可直接接在正文后的小说内容，不要标题、说明、提纲、Markdown 或道歉。",
    "",
    `小说：${project.title || "未命名小说"}`,
    `题材：${project.genre || "未设置"}`,
    `风格：${project.style || "自然克制"}`,
    `核心设定：${trimPromptText(project.premise, 1800) || "未设置"}`,
    `故事简介：${trimPromptText(outline.synopsis, 1200) || "未设置"}`,
    `主线推进：${trimPromptText(outline.mainArc, 1600) || "未设置"}`,
    `章节规划：${trimPromptText(outline.chapterPlan, 1600) || "未设置"}`,
    `伏笔与回收：${trimPromptText(outline.foreshadowPlan, 1200) || "未设置"}`,
    "",
    `当前章节：第 ${chapter.number} 章 ${chapter.title || "未命名章节"}`,
    `本章目标：${trimPromptText(chapter.goal, 900) || "未设置"}`,
    `本章摘要：${trimPromptText(chapter.summary, 1000) || "未设置"}`,
    "已启用剧情记忆：",
    memory || "- 暂无",
    "",
    "当前正文末段：",
    trimPromptText(chapter.content, 6500) || "（本章尚未开始，请直接写出一个自然的开场。）",
    "",
    `本次续写要求：${trimPromptText(instruction, 1600) || "自然续写，推进本章目标，保留后续空间。"}`
  ].join("\n");
}

export default function App() {
  const [phase, setPhase] = useState("checking");
  const [auth, setAuth] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [error, setError] = useState("");
  const [openedProject, setOpenedProject] = useState(null);
  const [openedProjectView, setOpenedProjectView] = useState("write");
  function ensureGenerationEntitlement() {
    return true;
  }

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      if (!isDesktop()) {
        if (!cancelled) {
          setError("请使用文灵 AI 桌面客户端启动此应用。");
          setPhase("unsupported");
        }
        return;
      }
      try {
        setAuth(LOCAL_AUTH);
        setWorkspace(await loadWorkspace(LOCAL_USER_ID));
        setPhase("ready");
      } catch (bootstrapError) {
        if (!cancelled) {
          setError(readError(bootstrapError));
          setPhase("unsupported");
        }
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleOpenProject(project, view = "write") {
    const document = await loadProject(project.id, auth.user.id);
    setOpenedProjectView(view);
    setOpenedProject(normalizeProjectDocument(document));
  }

  async function handleCloseProject() {
    setOpenedProject(null);
    setOpenedProjectView("write");
    const nextWorkspace = await loadWorkspace(auth.user.id).catch(() => null);
    if (nextWorkspace) setWorkspace(nextWorkspace);
  }

  if (phase === "checking") return <LoadingScreen />;
  if (phase === "unsupported") return <LoadingScreen message={error} />;
  if (openedProject) return <Writer auth={auth} workspace={workspace} onWorkspaceChange={setWorkspace} initialProject={openedProject} initialView={openedProjectView} onBack={handleCloseProject} onEnsureGenerationEntitlement={ensureGenerationEntitlement} />;
  return <Dashboard auth={auth} workspace={workspace} onWorkspaceChange={setWorkspace} onOpenProject={handleOpenProject} onEnsureGenerationEntitlement={ensureGenerationEntitlement} />;
}


function LoadingScreen({ message = "正在准备本地创作空间" }) {
  return (
    <main className="boot-screen">
      <div className="boot-mark"><Sparkles size={22} /></div>
      <strong>文灵 AI</strong>
      <span>{message}</span>
    </main>
  );
}

function Dashboard({ auth, workspace, onWorkspaceChange, onOpenProject, onEnsureGenerationEntitlement }) {
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [pendingWorkspacePath, setPendingWorkspacePath] = useState("");
  const [activePanel, setActivePanel] = useState("works");
  const projects = workspace?.projects || [];
  const atProjectLimit = false;

  async function refreshWorkspace() {
    const next = await loadWorkspace(auth.user.id);
    onWorkspaceChange(next);
  }

  async function applyWorkspaceChange(path, copyExisting) {
    setBusy(true);
    try {
      const next = await setWorkspaceDirectory(path, auth.user.id, copyExisting);
      onWorkspaceChange(next);
      setPendingWorkspacePath("");
      setNotice(copyExisting
        ? `已复制 ${next.migratedProjectCount || 0} 部作品并切换目录。旧目录副本仍保留。`
        : "已切换新作品目录。已有作品仍保留在原目录，可继续打开、导出或删除。");
    } catch (workspaceError) {
      setNotice(readError(workspaceError));
    } finally {
      setBusy(false);
    }
  }

  async function handleChooseWorkspace() {
    setBusy(true);
    let path = null;
    try {
      path = await chooseWorkspace();
    } catch (workspaceError) {
      setNotice(readError(workspaceError));
    } finally {
      setBusy(false);
    }
    if (!path) return;
    if (projects.length) {
      setPendingWorkspacePath(path);
      return;
    }
    await applyWorkspaceChange(path, false);
  }

  async function handleImport() {
    setBusy(true);
    try {
      const imported = await importProject(auth.user.id);
      if (imported) {
        await refreshWorkspace();
        setNotice(`已导入《${imported.title}》。`);
      }
    } catch (importError) {
      setNotice(readError(importError));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(project) {
    const confirmed = window.confirm(`确定删除《${project.title}》吗？\n\n作品会移入它所在目录的 .wenling-trash 文件夹，不会立即永久删除。`);
    if (!confirmed) return;
    setBusy(true);
    try {
      await deleteProject(project.id, auth.user.id);
      await refreshWorkspace();
      setNotice(`《${project.title}》已移入本地回收区。`);
    } catch (deleteError) {
      setNotice(readError(deleteError));
    } finally {
      setBusy(false);
    }
  }

  if (!workspace?.isConfigured) {
    return <WorkspaceSetupScreen
      busy={busy}
      notice={notice}
      onChoose={handleChooseWorkspace}
    />;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <AppBrand compact />

        <nav className="side-nav" aria-label="客户端导航">
          <button className={activePanel === "works" ? "nav-item active" : "nav-item"} onClick={() => setActivePanel("works")}><BookOpen size={18} />我的作品</button>
          <button className={activePanel === "tools" ? "nav-item active" : "nav-item"} onClick={() => setActivePanel("tools")}><PencilLine size={18} />创作工具</button>
          <button className={activePanel === "settings" ? "nav-item active" : "nav-item"} onClick={() => setActivePanel("settings")}><Settings size={18} />API 设置</button>
        </nav>

        <div className="sidebar-spacer" />
        <div className="local-mode-box">
          <span>运行模式</span>
          <strong>开源本地版</strong>
          <small>作品和 API 设置只保存在本机</small>
        </div>
      </aside>

      <main className="workspace-main">
        {activePanel === "settings" ? (
          <ApiSettingsPanel userId={auth.user.id} />
        ) : activePanel === "tools" ? (
          <CreativeToolsPanel
            projects={projects}
            busy={busy}
            onOpenProject={onOpenProject}
            onNewProject={() => setNewProjectOpen(true)}
            atProjectLimit={atProjectLimit}
            onImport={handleImport}
          />
        ) : <>
        <header className="workspace-header">
          <div>
            <span className="panel-kicker">本地创作空间</span>
            <h1>我的作品</h1>
            <p>所有小说、大纲和章节都保存在本机，不上传至文灵服务器。</p>
          </div>
          <div className="header-actions">
            <button className="icon-label-button" onClick={handleImport} disabled={busy}><Import size={17} />导入备份</button>
            <button className="primary-button" onClick={() => setNewProjectOpen(true)} disabled={busy || atProjectLimit} title={atProjectLimit ? "作品数量已达上限" : ""}><Plus size={18} />新建小说</button>
          </div>
        </header>

        <section className="workspace-location" aria-label="本地作品目录">
          <FolderOpen size={19} />
          <div><span>作品目录</span><strong>{workspace?.workspacePath || "正在读取..."}</strong></div>
          <button className="text-button" onClick={handleChooseWorkspace} disabled={busy}>更改目录</button>
        </section>

        {notice ? <div className="notice"><CircleHelp size={16} />{notice}<button onClick={() => setNotice("")} aria-label="关闭提示">×</button></div> : null}

        {projects.length ? (
          <section className="project-grid" aria-label="本地小说列表">
            {projects.map((project) => (
              <article className="project-card" key={project.id}>
                <div className="project-card-head">
                  <div className="project-icon"><BookOpen size={21} /></div>
                  <button className="icon-button" onClick={() => handleDelete(project)} disabled={busy} title={`删除《${project.title}》`}><Trash2 size={17} /></button>
                </div>
                <h2>{project.title}</h2>
                <p>{project.genre || "未设置题材"}</p>
                <div className="project-stats"><span>{project.chapterCount} 章</span><span>{project.wordCount.toLocaleString()} 字</span></div>
                <footer><span>{formatRelativeTime(project.updatedAt)}</span><button className="open-project" onClick={() => onOpenProject(project)}>打开 <ChevronRight size={15} /></button></footer>
              </article>
            ))}
          </section>
        ) : (
          <section className="empty-workspace">
            <div className="empty-symbol"><BookOpen size={29} /></div>
            <h2>这里还没有小说</h2>
            <p>从一部新作品开始，或导入此前导出的完整备份。</p>
            <div className="empty-actions">
              <button className="primary-button" onClick={() => setNewProjectOpen(true)} disabled={busy || atProjectLimit} title={atProjectLimit ? "作品数量已达上限" : ""}><Plus size={18} />新建小说</button>
              <button className="icon-label-button" onClick={handleImport} disabled={busy}><Import size={17} />导入备份</button>
            </div>
          </section>
        )}
        </>}
      </main>

      {newProjectOpen ? <NewProjectDialog userId={auth.user.id} onEnsureGenerationEntitlement={onEnsureGenerationEntitlement} onClose={() => setNewProjectOpen(false)} onCreated={async (input) => {
        setBusy(true);
        try {
          const created = await createProject(input, auth.user.id);
          await refreshWorkspace();
          setNewProjectOpen(false);
          setNotice(`已在本地创建《${created.title}》。`);
        } catch (createError) {
          setNotice(readError(createError));
        } finally {
          setBusy(false);
        }
      }} /> : null}
      {pendingWorkspacePath ? <WorkspaceMigrationDialog
        path={pendingWorkspacePath}
        projectCount={projects.length}
        busy={busy}
        onCancel={() => setPendingWorkspacePath("")}
        onCopyAndSwitch={() => applyWorkspaceChange(pendingWorkspacePath, true)}
        onSwitchOnly={() => applyWorkspaceChange(pendingWorkspacePath, false)}
      /> : null}
    </div>
  );
}

function WorkspaceMigrationDialog({ path, projectCount, busy, onCancel, onCopyAndSwitch, onSwitchOnly }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="project-dialog workspace-migration-dialog" role="dialog" aria-modal="true" aria-labelledby="workspace-migration-title">
        <header className="dialog-header">
          <div><span className="panel-kicker">作品目录</span><h2 id="workspace-migration-title">切换作品目录</h2></div>
          <button className="icon-button" type="button" onClick={onCancel} title="取消" disabled={busy}>×</button>
        </header>
        <div className="project-form">
          <p>新目录：{path}</p>
          <p>当前有 {projectCount} 部作品。复制后会使用新目录，旧目录的原文件会保留。</p>
          <div className="dialog-actions">
            <button className="icon-label-button" type="button" onClick={onCancel} disabled={busy}>取消</button>
            <button className="icon-label-button" type="button" onClick={onSwitchOnly} disabled={busy}>仅切换目录</button>
            <button className="primary-button" type="button" onClick={onCopyAndSwitch} disabled={busy}>{busy ? "正在复制" : "复制作品并切换"}</button>
          </div>
        </div>
      </section>
    </div>
  );
}

function WorkspaceSetupScreen({ busy, notice, onChoose }) {
  return (
    <main className="workspace-setup-screen">
      <header className="workspace-setup-header">
        <AppBrand />
        <div className="workspace-setup-account"><span>开源本地版</span></div>
      </header>
      <section className="workspace-setup-panel" aria-labelledby="workspace-setup-title">
        <div className="workspace-setup-icon"><FolderOpen size={30} /></div>
        <span className="panel-kicker">本地创作空间</span>
        <h1 id="workspace-setup-title">选择作品目录</h1>
        <p>小说、大纲、章节和完整备份将保存到你选择的本地目录。</p>
        {notice ? <div className="form-error">{notice}</div> : null}
        <button className="primary-button workspace-setup-action" type="button" onClick={onChoose} disabled={busy}>
          <FolderOpen size={18} />{busy ? "正在设置" : "选择目录"}
        </button>
      </section>
    </main>
  );
}

function CreativeToolsPanel({ projects, busy, atProjectLimit, onOpenProject, onNewProject, onImport }) {
  const totalChapters = projects.reduce((total, project) => total + Number(project.chapterCount || 0), 0);
  const totalWords = projects.reduce((total, project) => total + Number(project.wordCount || 0), 0);
  const recentProjects = [...projects].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  const latestProject = recentProjects[0];

  const tools = [
    {
      icon: <FileText size={20} />,
      title: "章节工作台",
      body: "写正文、维护章节目标和摘要，并从当前章节发起 AI 续写。",
      action: latestProject ? () => onOpenProject(latestProject, "write") : onNewProject,
      label: latestProject ? "继续写最近作品" : "新建小说"
    },
    {
      icon: <BookOpen size={20} />,
      title: "大纲与设定",
      body: "管理简介、主线、阶段规划、章节计划和伏笔回收。",
      action: latestProject ? () => onOpenProject(latestProject, "outline") : onNewProject,
      label: latestProject ? "打开大纲" : "先创建作品"
    },
    {
      icon: <Brain size={20} />,
      title: "剧情记忆库",
      body: "沉淀人物状态、道具归属、关键事件和后续约束。",
      action: latestProject ? () => onOpenProject(latestProject, "memory") : onImport,
      label: latestProject ? "管理记忆" : "导入备份"
    },
    {
      icon: <Sparkles size={20} />,
      title: "AI 创作助手",
      body: "基于本地大纲、章节和已选记忆生成续写内容。",
      action: latestProject ? () => onOpenProject(latestProject, "tools") : onNewProject,
      label: latestProject ? "进入助手" : "新建小说"
    }
  ];

  return (
    <section className="creative-tools-panel">
      <header className="workspace-header tools-header">
        <div>
          <span className="panel-kicker">本地创作工具</span>
          <h1>创作工具</h1>
          <p>从作品、大纲、记忆和 AI 续写进入同一套本地工作流。</p>
        </div>
        <div className="header-actions">
          <button className="icon-label-button" onClick={onImport} disabled={busy}><Import size={17} />导入备份</button>
          <button className="primary-button" onClick={onNewProject} disabled={busy || atProjectLimit} title={atProjectLimit ? "作品数量已达上限" : ""}><Plus size={18} />新建小说</button>
        </div>
      </header>

      <section className="tools-summary" aria-label="创作概览">
        <article><span>本地作品</span><strong>{projects.length}</strong></article>
        <article><span>章节</span><strong>{totalChapters}</strong></article>
        <article><span>总字数</span><strong>{totalWords.toLocaleString()}</strong></article>
        <article><span>最近编辑</span><strong>{latestProject ? formatRelativeTime(latestProject.updatedAt) : "--"}</strong></article>
      </section>

      <section className="tool-grid" aria-label="创作工具入口">
        {tools.map((tool) => (
          <article className="tool-card" key={tool.title}>
            <div className="tool-icon">{tool.icon}</div>
            <h2>{tool.title}</h2>
            <p>{tool.body}</p>
            <button className="open-project" onClick={tool.action} disabled={busy}>{tool.label} <ChevronRight size={15} /></button>
          </article>
        ))}
      </section>

      <section className="tools-projects">
        <div className="tools-section-head">
          <div><span className="panel-kicker">作品入口</span><h2>选择作品开始创作</h2></div>
        </div>
        {recentProjects.length ? (
          <div className="tools-project-list">
            {recentProjects.map((project) => (
              <article className="tools-project-row" key={project.id}>
                <div className="project-icon"><BookOpen size={19} /></div>
                <div className="tools-project-main">
                  <strong>{project.title}</strong>
                  <span>{project.genre || "未设置题材"} · {project.chapterCount} 章 · {Number(project.wordCount || 0).toLocaleString()} 字</span>
                </div>
                <div className="tools-project-actions">
                  <button onClick={() => onOpenProject(project, "write")} disabled={busy}>继续写</button>
                  <button onClick={() => onOpenProject(project, "outline")} disabled={busy}>大纲</button>
                  <button onClick={() => onOpenProject(project, "memory")} disabled={busy}>记忆库</button>
                  <button className="primary" onClick={() => onOpenProject(project, "tools")} disabled={busy}>助手</button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <section className="empty-workspace tools-empty">
            <div className="empty-symbol"><PencilLine size={29} /></div>
            <h2>还没有可使用的创作项目</h2>
            <p>先创建一部小说，或导入此前导出的完整备份。</p>
            <div className="empty-actions">
              <button className="primary-button" onClick={onNewProject} disabled={busy || atProjectLimit}><Plus size={18} />新建小说</button>
              <button className="icon-label-button" onClick={onImport} disabled={busy}><Import size={17} />导入备份</button>
            </div>
          </section>
        )}
      </section>
    </section>
  );
}

function ApiSettingsPanel({ userId }) {
  const [settings, setSettings] = useState(() => ({ ...DEFAULT_API_SETTINGS }));
  const [apiKey, setApiKey] = useState("");
  const [apiKeySaved, setApiKeySaved] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [revealingApiKey, setRevealingApiKey] = useState(false);
  const [apiKeyRevealedFromStorage, setApiKeyRevealedFromStorage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setSettings(null);
    setApiKey("");
    setApiKeySaved(false);
    setShowApiKey(false);
    setRevealingApiKey(false);
    setApiKeyRevealedFromStorage(false);
    setStatus("");
    setError("");
    withTimeout(getApiSettings(userId), 8000, "读取本地 API 设置超时，请重试。")
      .then((result) => {
        if (cancelled) return;
        const nextSettings = normalizeLocalApiSettings(result);
        const hasStoredApiKey = Boolean(nextSettings.apiKeyConfigured);
        setSettings(nextSettings);
        setApiKey(apiKeyDisplay(hasStoredApiKey));
        setApiKeySaved(hasStoredApiKey);
        setApiKeyRevealedFromStorage(false);
      })
      .catch((loadError) => {
        if (!cancelled) setError(readError(loadError));
      });
    return () => {
      cancelled = true;
    };
  }, [userId, loadAttempt]);

  function update(field, value) {
    setSettings((current) => ({ ...current, [field]: value }));
    setStatus("");
    setError("");
  }

  function updateApiKey(value) {
    setApiKey(String(value || "").replaceAll(SAVED_API_KEY_MASK, ""));
    setApiKeyRevealedFromStorage(false);
    setStatus("");
    setError("");
  }

  async function toggleApiKeyVisibility() {
    if (showApiKey) {
      setShowApiKey(false);
      if (apiKeyRevealedFromStorage) {
        setApiKey(apiKeyDisplay(apiKeySaved));
        setApiKeyRevealedFromStorage(false);
      }
      return;
    }
    const currentDraft = apiKeyDraft(apiKey);
    if (apiKeySaved && !currentDraft) {
      setRevealingApiKey(true);
      setStatus("");
      setError("");
      try {
        const result = await revealApiKey(userId);
        const storedApiKey = String(result?.apiKey || result?.api_key || "").trim();
        if (!storedApiKey) {
          setApiKey("");
          setApiKeySaved(false);
          setApiKeyRevealedFromStorage(false);
          setError("本机没有保存 API Key。");
          return;
        }
        setApiKey(storedApiKey);
        setApiKeySaved(true);
        setApiKeyRevealedFromStorage(true);
        setShowApiKey(true);
      } catch (revealError) {
        setError(readError(revealError));
      } finally {
        setRevealingApiKey(false);
      }
      return;
    }
    setShowApiKey(true);
  }

  async function testConnection() {
    const apiKeyForTest = apiKeyDraft(apiKey);
    if (!apiKeyForTest && !apiKeySaved) {
      setError("请先输入 API Key，再测试连接。");
      return;
    }
    setTesting(true);
    setStatus("");
    setError("");
    try {
      const result = await testApiConnection({ ...settings, apiKey: apiKeyForTest, userId });
      setStatus(result.message || "连接测试成功，可以保存到本机。");
    } catch (testError) {
      setError(readError(testError));
    } finally {
      setTesting(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!settings) return;
    setBusy(true);
    setStatus("");
    setError("");
    try {
      const apiKeyForSave = apiKeyDraft(apiKey);
      const hasNewApiKey = Boolean(apiKeyForSave);
      const saved = normalizeLocalApiSettings(await saveApiSettings(userId, { ...settings, apiKey: apiKeyForSave }));
      const hasSavedApiKey = Boolean(saved.apiKeyConfigured || hasNewApiKey);
      setSettings(saved);
      setApiKey(apiKeyDisplay(hasSavedApiKey));
      setApiKeySaved(hasSavedApiKey);
      setApiKeyRevealedFromStorage(false);
      setShowApiKey(false);
      setStatus(
        hasNewApiKey
          ? "API Key 和连接信息已保存到本机。"
          : hasSavedApiKey
            ? "连接信息已保存到本机；API Key 未修改。"
            : "连接信息已保存到本机；API Key 尚未设置。"
      );
    } catch (saveError) {
      setError(readError(saveError));
    } finally {
      setBusy(false);
    }
  }

  if (!settings) {
    if (error) {
      return <section className="settings-loading settings-load-error"><CircleHelp size={21} /><strong>无法读取本地 API 设置</strong><span>{error}</span><button className="icon-label-button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}><ChevronRight size={16} />重试</button></section>;
    }
    return <section className="settings-loading"><LoaderCircle className="spin" size={21} /><span>正在读取本地 API 设置</span></section>;
  }

  return (
    <section className="api-settings-panel">
      <header className="settings-header"><span className="panel-kicker">本地 API 设置</span><h1>模型连接</h1><p>使用你自己的模型服务与密钥。</p></header>
      <form onSubmit={submit} className="api-settings-form">
        <div className="settings-section">
          <div className="settings-section-heading"><h2>连接信息</h2><span>按填写地址直接请求</span></div>
          <div className="settings-grid">
            <label><span>接口地址</span><input value={settings.baseUrl} onChange={(event) => update("baseUrl", event.target.value)} placeholder="https://api.example.com/v1" disabled={busy} /></label>
            <label><span>模型名称</span><input value={settings.model} onChange={(event) => update("model", event.target.value)} placeholder="填写模型标识" disabled={busy} /></label>
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-section-heading"><h2>生成参数</h2></div>
          <div className="settings-grid narrow">
            <label><span>Temperature</span><input type="number" min="0" max="2" step="0.01" value={settings.temperature} onChange={(event) => update("temperature", event.target.value)} disabled={busy} /></label>
            <label><span>Max Tokens</span><input type="number" min="128" max="32000" step="1" value={settings.maxTokens} onChange={(event) => update("maxTokens", event.target.value)} disabled={busy} /></label>
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-section-heading"><h2>API Key</h2>{apiKeySaved ? <span className="settings-pill">已保存到客户端文件</span> : null}</div>
          <label><span>API Key</span><div className="api-key-control"><input type={showApiKey ? "text" : "password"} value={apiKey} onFocus={(event) => event.target.select()} onChange={(event) => updateApiKey(event.target.value)} placeholder={apiKeySaved ? "已保存到客户端文件，如需修改请重新输入" : "输入你的 API Key"} autoComplete="off" disabled={busy} /><button className="icon-button" type="button" onClick={toggleApiKeyVisibility} disabled={busy || revealingApiKey} title={showApiKey ? "隐藏 API Key" : "显示 API Key"} aria-label={showApiKey ? "隐藏 API Key" : "显示 API Key"}>{revealingApiKey ? <LoaderCircle className="spin" size={17} /> : showApiKey ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
        </div>

        {error ? <div className="form-error">{error}</div> : null}
        {status ? <div className="settings-success"><Check size={16} />{status}</div> : null}
        <footer className="settings-actions"><button className="icon-label-button" type="button" onClick={testConnection} disabled={busy || testing}>{testing ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}测试连接</button><button className="primary-button" type="submit" disabled={busy || testing}>{busy ? <LoaderCircle className="spin" size={17} /> : <Save size={17} />}保存到本机</button></footer>
      </form>
    </section>
  );
}

function ProjectTaskRail({
  projects,
  currentProject,
  busy,
  generationQueue,
  queueNotice,
  atProjectLimit,
  projectLimit,
  onBack,
  onOpenAssistant,
  onNewProject,
  onSwitchProject,
  onEnqueueProject,
  onPauseProject,
  onResumeProject,
  onStopProject,
  onRetryProject,
  onClearFinishedJobs,
  onConcurrencyChange,
  onImportProject,
  onExportBackup,
  onExportMarkdown,
  onOpenSettings,
  collapsed,
  onToggleCollapsed
}) {
  const [query, setQuery] = useState("");
  const [queueLimit, setQueueLimit] = useState("5");
  const cleanQuery = query.trim().toLowerCase();
  const filteredProjects = (projects || []).filter((item) => {
    if (!cleanQuery) return true;
    return [item.title, item.genre, item.style].join(" ").toLowerCase().includes(cleanQuery);
  });
  const queueStats = generationQueueStats(generationQueue);

  if (collapsed) {
    return (
      <aside className="project-task-rail collapsed">
        <button className="project-rail-expand" type="button" onClick={onToggleCollapsed} title="展开小说侧栏" aria-label="展开小说侧栏">
          <ChevronRight size={17} />
          <BookOpen size={18} />
          <span>小说</span>
        </button>
      </aside>
    );
  }

  return (
    <aside className="project-task-rail">
      <div className="project-task-brand">
        <div className="brand-symbol mini"><BookOpen size={18} /></div>
        <div className="project-task-brand-main"><strong>文灵 AI</strong><button type="button" onClick={onBack}>返回作品首页</button></div>
        <button className="project-rail-toggle" type="button" onClick={onToggleCollapsed} title="收起小说侧栏" aria-label="收起小说侧栏"><ChevronLeft size={17} /></button>
      </div>

      <button className="project-assistant-button" onClick={onOpenAssistant} disabled={busy}><Sparkles size={16} />文灵助手</button>
      <button className="project-new-button" onClick={onNewProject} disabled={busy || atProjectLimit} title={atProjectLimit ? `最多创建 ${projectLimit} 部小说` : ""}><Plus size={16} />新建小说</button>

      <label className="project-rail-search">
        <span><Search size={13} />搜索作品</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="小说名、题材、风格" />
      </label>

      <div className="project-task-list">
        {filteredProjects.length ? filteredProjects.map((item) => {
          const active = item.id === currentProject.id;
          const meta = compactUnique([item.genre, item.style]).join(" / ") || "未设置题材";
          const status = projectQueueStatus(generationQueue, item.id);
          const projectStats = generationQueueStats(generationQueue, item.id);
          return (
            <article className={active ? "project-task-card active" : "project-task-card"} key={item.id}>
              <button type="button" onClick={() => onSwitchProject(item)} disabled={busy}>
                <strong>{item.title || "未命名小说"}</strong>
                <span>{meta}</span>
                <small>{Number(item.chapterCount || 0)} 章 · {Number(item.wordCount || 0).toLocaleString()} 字 · {Number(item.memoryCount || 0)} 条记忆</small>
              </button>
              <div className="project-task-state"><span>{active ? "当前编辑" : GENERATION_JOB_STATUS_LABEL[status]}</span><em>{formatRelativeTime(item.updatedAt)}</em></div>
              {projectStats.total ? <div className="project-task-progress">{projectStats.done}/{projectStats.total} 完成{projectStats.failed ? ` · ${projectStats.failed} 失败` : ""}</div> : null}
              <div className="project-task-card-actions">
                <button type="button" onClick={() => onEnqueueProject(item, queueLimit)} disabled={busy}>加入队列</button>
                {projectStats.waiting ? <button type="button" onClick={() => onPauseProject(item.id)} disabled={busy}>暂停</button> : null}
                {projectStats.paused ? <button type="button" onClick={() => onResumeProject(item.id)} disabled={busy}>继续</button> : null}
                {projectStats.failed ? <button type="button" onClick={() => onRetryProject(item.id)} disabled={busy}>重试</button> : null}
                {projectStats.waiting || projectStats.paused || projectStats.failed ? <button type="button" onClick={() => onStopProject(item.id)} disabled={busy}>停止</button> : null}
              </div>
            </article>
          );
        }) : <div className="project-task-empty">没有匹配的作品。</div>}
      </div>

      <section className="project-queue-panel">
        <div className="project-queue-head"><span>后台队列</span><strong>{queueStats.running} / {generationQueue?.concurrency || 1}</strong></div>
        <div className="project-queue-grid">
          <label><span>每次加入</span><input type="number" min="1" max="50" value={queueLimit} onChange={(event) => setQueueLimit(event.target.value)} /></label>
          <label><span>并发数</span><input type="number" min="1" max="2" value={generationQueue?.concurrency || 1} onChange={(event) => onConcurrencyChange(event.target.value)} /></label>
        </div>
        <div className="project-queue-stats">
          <span>等待 {queueStats.waiting}</span>
          <span>运行 {queueStats.running}</span>
          <span>失败 {queueStats.failed}</span>
        </div>
        {queueNotice ? <p>{queueNotice}</p> : null}
        <button type="button" onClick={onClearFinishedJobs} disabled={busy || !(queueStats.done || queueStats.stopped)}>清理已完成/停止</button>
      </section>

      <div className="project-account-card">
        <span>运行模式</span>
        <strong>开源本地版</strong>
        <small>无需账号，作品仅保存在本机</small>
      </div>

      <div className="project-task-actions">
        <button type="button" onClick={onOpenSettings} disabled={busy}><Settings size={15} />API 设置</button>
        <button type="button" onClick={onExportBackup} disabled={busy}><Download size={15} />导出完整备份</button>
        <button type="button" onClick={onExportMarkdown} disabled={busy}><FileText size={15} />导出 Markdown</button>
        <button type="button" onClick={onImportProject} disabled={busy}><Import size={15} />导入小说备份</button>
      </div>
    </aside>
  );
}

function Writer({ auth, workspace, onWorkspaceChange, initialProject, initialView = "write", onBack, onEnsureGenerationEntitlement }) {
  const [project, setProject] = useState(() => normalizeProjectDocument(initialProject));
  const [activeChapterId, setActiveChapterId] = useState(initialProject.chapters[0]?.id || "");
  const [activeView, setActiveView] = useState(initialView);
  const [projectRailCollapsed, setProjectRailCollapsed] = useState(false);
  const [writeMode, setWriteMode] = useState("replace");
  const [contextPreviewOpen, setContextPreviewOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [workspaceBusy, setWorkspaceBusy] = useState("");
  const [generationQueue, setGenerationQueue] = useState(() => normalizeGenerationQueue());
  const [queueNotice, setQueueNotice] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [batch, setBatch] = useState({ running: false, done: 0, total: 0, phase: "", current: "" });
  const [memoryDrafts, setMemoryDrafts] = useState([]);
  const stopBatchRef = useRef(false);
  const [chapterDirty, setChapterDirty] = useState(false);
  const [projectDirty, setProjectDirty] = useState(false);
  const [saveState, setSaveState] = useState("saved");
  const [error, setError] = useState("");
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const saveTimerRef = useRef(null);
  const revisionRef = useRef(0);
  const projectRevisionRef = useRef(0);
  const projectSaveTimerRef = useRef(null);
  const writeQueueRef = useRef(Promise.resolve());
  const chapterDirtyRef = useRef(false);
  const projectDirtyRef = useRef(false);
  const projectRef = useRef(project);
  const generationQueueRef = useRef(generationQueue);
  const generationQueueWriteRef = useRef(Promise.resolve());
  const activeGenerationJobsRef = useRef(new Set());

  async function generateText(input) {
    onEnsureGenerationEntitlement();
    return generateLocalText(auth.user.id, input);
  }

  async function generateTextStream(input, onDelta) {
    onEnsureGenerationEntitlement();
    return generateLocalTextStream(auth.user.id, input, onDelta);
  }

  async function auditGeneratedChapter(projectDocument, targetChapter, candidateText) {
    const local = localChapterValidation(candidateText);
    const result = await generateText({
      prompt: buildContinuityAuditPrompt(projectDocument, targetChapter, candidateText),
      temperature: 0.1,
      maxTokens: 1400
    });
    const audit = normalizeContinuityAudit(parseJsonFromAiText(result.text));
    return {
      ...audit,
      passed: local.passed && audit.passed,
      localIssues: local.issues,
      localNaturalnessRisks: local.naturalnessRisks
    };
  }

  function auditFailureMessage(audit) {
    const issues = [
      ...(audit?.localIssues || []),
      ...(audit?.conflicts || []).map((item) => item.evidence || item.actual || item.expected),
      ...(audit?.missingGoals || []).map((item) => item.evidence || item.expected),
      ...(audit?.summaryDeviations || []).map((item) => item.evidence || item.expected),
      ...(audit?.naturalnessRisks || []).filter((item) => item.severity === "error").map((item) => item.evidence || item.actual || item.expected),
      ...(audit?.localNaturalnessRisks || [])
    ].filter(Boolean);
    return issues.slice(0, 3).join("；") || "独立审核未通过，但没有返回可定位的问题。";
  }

  async function generateNaturalChapter(projectDocument, targetChapter, instruction, options = {}) {
    const prefix = String(options.prefix || "");
    const onStage = typeof options.onStage === "function" ? options.onStage : () => undefined;
    const proseMaxTokens = chapterGenerationMaxTokens(projectDocument);
    onStage("正在生成情节初稿");
    let streamedText = "";
    const generation = options.stream
      ? await generateTextStream({
        prompt: buildContextPrompt(projectDocument, targetChapter, instruction),
        maxTokens: proseMaxTokens
      }, (delta) => {
        streamedText += delta;
      })
      : await generateText({
        prompt: buildContextPrompt(projectDocument, targetChapter, instruction),
        maxTokens: proseMaxTokens
      });
    const draftSegment = cleanGeneratedChapterText(generation.text || streamedText, targetChapter);
    if (!draftSegment) throw new Error("模型没有返回可写入正文。");
    onStage("正在定位模板化表达");
    const critiqueResult = await generateText({
      prompt: buildNaturalnessCritiquePrompt(projectDocument, targetChapter, draftSegment),
      temperature: 0.1,
      maxTokens: 1800
    });
    const critique = normalizeNaturalnessCritique(parseJsonFromAiText(critiqueResult.text));
    if (critique.problems.length < 2) {
      throw new Error("模板化表达诊断没有返回足够的可定位问题，本章未保存。");
    }

    onStage("正在自然化重写正文");
    let naturalizedStream = "";
    const naturalization = options.stream
      ? await generateTextStream({
        prompt: buildNaturalizationPrompt(projectDocument, targetChapter, draftSegment, critique),
        temperature: 0.72,
        maxTokens: proseMaxTokens
      }, (delta) => {
        naturalizedStream += delta;
      })
      : await generateText({
        prompt: buildNaturalizationPrompt(projectDocument, targetChapter, draftSegment, critique),
        temperature: 0.72,
        maxTokens: proseMaxTokens
      });
    let generatedSegment = cleanGeneratedChapterText(naturalization.text || naturalizedStream, targetChapter);
    if (!generatedSegment) throw new Error("自然化重写没有返回可写入正文。");
    const retentionIssues = naturalizationRetentionIssues(draftSegment, generatedSegment);
    let candidate = `${prefix}${generatedSegment}`.trim();

    onStage("正在审核上下文、目标和摘要");
    let audit = await auditGeneratedChapter(projectDocument, targetChapter, candidate);
    if (retentionIssues.length) {
      audit = {
        ...audit,
        passed: false,
        localIssues: [...(audit.localIssues || []), ...retentionIssues]
      };
    }
    const blockingNaturalness = (audit.naturalnessRisks || []).some((item) => item.severity === "error");
    const blockingLocalNaturalness = (audit.localNaturalnessRisks || []).length > 0;
    if (!audit.passed || blockingNaturalness || blockingLocalNaturalness) {
      onStage("正在自动修复未通过的片段");
      let repairedStream = "";
      const repair = await generateTextStream({
        prompt: buildContinuityRepairPrompt(
          projectDocument,
          targetChapter,
          generatedSegment,
          audit,
          [...(audit.localIssues || []), ...(audit.localNaturalnessRisks || [])]
        ),
        temperature: 0.55,
        maxTokens: proseMaxTokens
      }, (delta) => {
        repairedStream += delta;
      });
      generatedSegment = cleanGeneratedChapterText(repair.text || repairedStream, targetChapter);
      if (!generatedSegment) throw new Error("连续性修复没有返回可写入正文。");
      candidate = `${prefix}${generatedSegment}`.trim();
      onStage("正在复核修复结果");
      audit = await auditGeneratedChapter(projectDocument, targetChapter, candidate);
      const repairedRetentionIssues = naturalizationRetentionIssues(draftSegment, generatedSegment);
      if (repairedRetentionIssues.length) {
        audit = {
          ...audit,
          passed: false,
          localIssues: [...(audit.localIssues || []), ...repairedRetentionIssues]
        };
      }
    }

    const finalNaturalnessBlocking = (audit.naturalnessRisks || []).some((item) => item.severity === "error")
      || (audit.localNaturalnessRisks || []).length > 0;
    if (!audit.passed || finalNaturalnessBlocking) {
      throw new Error(`正文连续性审核未通过，本章未保存：${auditFailureMessage(audit)}`);
    }
    return { text: candidate, audit };
  }

  const chapter = useMemo(
    () => project.chapters.find((item) => item.id === activeChapterId) || project.chapters[0] || null,
    [project.chapters, activeChapterId]
  );
  const contextMemory = useMemo(() => contextProjectMemories(project, chapter), [project, chapter]);
  const projectWordCount = useMemo(() => (project.chapters || []).reduce((total, item) => total + String(item.content || "").length, 0), [project.chapters]);
  const projectSummaries = useMemo(() => {
    const summaries = workspace?.projects || [];
    const currentSummary = {
      id: project.id,
      title: project.title,
      genre: project.genre,
      style: project.style,
      chapterCount: project.chapters.length,
      wordCount: projectWordCount,
      memoryCount: project.memory?.length || 0,
      updatedAt: project.updatedAt
    };
    if (!summaries.some((item) => item.id === project.id)) return [currentSummary, ...summaries];
    return summaries.map((item) => item.id === project.id ? { ...item, ...currentSummary } : item);
  }, [project, projectWordCount, workspace?.projects]);
  const projectLimit = Number.MAX_SAFE_INTEGER;
  const atProjectLimit = false;

  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  useEffect(() => {
    generationQueueRef.current = generationQueue;
  }, [generationQueue]);

  useEffect(() => {
    let cancelled = false;
    async function loadQueue() {
      try {
        const loaded = normalizeGenerationQueue(await loadGenerationJobs(auth.user.id));
        if (!cancelled) {
          generationQueueRef.current = loaded;
          setGenerationQueue(loaded);
        }
      } catch (queueError) {
        if (!cancelled) setQueueNotice(`读取生成队列失败：${readError(queueError)}`);
      }
    }
    loadQueue();
    return () => {
      cancelled = true;
    };
  }, [auth.user.id, workspace?.workspacePath]);

  useEffect(() => {
    startGenerationScheduler();
  }, [generationQueue]);

  function setChapterDirtyState(value) {
    chapterDirtyRef.current = value;
    setChapterDirty(value);
  }

  function setProjectDirtyState(value) {
    projectDirtyRef.current = value;
    setProjectDirty(value);
  }

  function setSaveStateFromDirty() {
    setSaveState(chapterDirtyRef.current || projectDirtyRef.current ? "pending" : "saved");
  }

  function enqueueWrite(operation) {
    const next = writeQueueRef.current.then(operation, operation);
    writeQueueRef.current = next.then(() => undefined, () => undefined);
    return next;
  }

  function commitGenerationQueue(updater) {
    const current = generationQueueRef.current;
    const rawNext = typeof updater === "function" ? updater(current) : updater;
    const next = normalizeGenerationQueue({ ...rawNext, updatedAt: new Date().toISOString() });
    generationQueueRef.current = next;
    setGenerationQueue(next);
    generationQueueWriteRef.current = generationQueueWriteRef.current
      .then(() => saveGenerationJobs(auth.user.id, next))
      .catch((queueError) => {
        setQueueNotice(`保存生成队列失败：${readError(queueError)}`);
      });
    return next;
  }

  function updateGenerationJob(jobId, patch) {
    return commitGenerationQueue((queue) => ({
      ...queue,
      jobs: queue.jobs.map((job) => job.id === jobId ? normalizeGenerationJob({ ...job, ...patch, updatedAt: new Date().toISOString() }) : job)
    }));
  }

  async function runGenerationJob(job) {
    if (activeGenerationJobsRef.current.has(job.id)) return;
    activeGenerationJobsRef.current.add(job.id);
    updateGenerationJob(job.id, { status: "running", startedAt: new Date().toISOString(), error: "" });
    try {
      const loadedProject = normalizeProjectDocument(await loadProject(job.projectId, auth.user.id));
      const target = loadedProject.chapters.find((item) => item.id === job.chapterId);
      if (!target) throw new Error("找不到任务对应的章节。");
      if (String(target.content || "").trim()) {
        updateGenerationJob(job.id, { status: "done", finishedAt: new Date().toISOString(), error: "章节已有正文，已跳过。" });
        return;
      }
      const generated = await generateNaturalChapter(
        loadedProject,
        target,
        "请直接生成自然化的完整本章正文，严格完成本章目标和摘要，并为下一章留下可连续承接的状态。",
        { stream: true, onStage: (stage) => setQueueNotice(`${job.projectTitle} 第 ${job.chapterNumber} 章：${stage}`) }
      );
      const text = generated.text;
      let saved = normalizeProjectDocument(await saveChapter(loadedProject.id, auth.user.id, {
        ...target,
        content: text,
        summary: target.summary || generated.audit.endStateSummary || trimPromptText(text, 220)
      }));
      saved = await persistGeneratedEndState(saved, target, generated.audit);
      if (projectRef.current.id === job.projectId && !chapterDirtyRef.current && !projectDirtyRef.current) {
        setProject(saved);
        setActiveChapterId(job.chapterId);
        setSaveState("saved");
      }
      await refreshWriterWorkspace().catch(() => undefined);
      updateGenerationJob(job.id, { status: "done", finishedAt: new Date().toISOString(), error: "" });
      setQueueNotice(`已完成《${job.projectTitle}》第 ${job.chapterNumber} 章。`);
    } catch (jobError) {
      updateGenerationJob(job.id, {
        status: "failed",
        finishedAt: new Date().toISOString(),
        retryCount: Number(job.retryCount || 0) + 1,
        error: readError(jobError)
      });
      setQueueNotice(`生成失败：${job.projectTitle} 第 ${job.chapterNumber} 章，${readError(jobError)}`);
    } finally {
      activeGenerationJobsRef.current.delete(job.id);
      window.setTimeout(() => startGenerationScheduler(), 0);
    }
  }

  function startGenerationScheduler() {
    const queue = generationQueueRef.current;
    const running = activeGenerationJobsRef.current.size;
    const slots = Math.max(0, Number(queue.concurrency || 1) - running);
    if (!slots) return;
    const activeProjects = new Set(
      queue.jobs
        .filter((job) => job.status === "running" || activeGenerationJobsRef.current.has(job.id))
        .map((job) => job.projectId)
    );
    const nextJobs = [];
    for (const job of queue.jobs) {
      if (nextJobs.length >= slots) break;
      if (job.status !== "waiting") continue;
      if (activeProjects.has(job.projectId)) continue;
      activeProjects.add(job.projectId);
      nextJobs.push(job);
    }
    nextJobs.forEach((job) => runGenerationJob(job));
  }

  function updateChapter(field, value) {
    if (!chapter) return;
    revisionRef.current += 1;
    setProject((current) => ({
      ...current,
      chapters: current.chapters.map((item) => item.id === chapter.id ? { ...item, [field]: value } : item)
    }));
    setChapterDirtyState(true);
    setSaveState("pending");
    setError("");
  }

  async function persistChapter(snapshot = project, chapterId = activeChapterId, revision = revisionRef.current) {
    const target = snapshot.chapters.find((item) => item.id === chapterId);
    if (!target) return true;
    setSaveState("saving");
    return enqueueWrite(async () => {
      try {
        const saved = await saveChapter(snapshot.id, auth.user.id, target);
        if (revision === revisionRef.current) {
          const savedChapter = saved.chapters.find((item) => item.id === chapterId);
          if (savedChapter) {
            setProject((current) => ({
              ...current,
              chapters: current.chapters.map((item) => item.id === chapterId ? savedChapter : item),
              updatedAt: saved.updatedAt || current.updatedAt
            }));
          }
          setChapterDirtyState(false);
        }
        setSaveStateFromDirty();
        return true;
      } catch (saveError) {
        setSaveState("error");
        setError(readError(saveError));
        return false;
      }
    });
  }

  function updateProjectField(field, value) {
    projectRevisionRef.current += 1;
    setProject((current) => ({ ...current, [field]: value }));
    setProjectDirtyState(true);
    setSaveState("pending");
    setError("");
  }

  function updateOutlineField(field, value) {
    projectRevisionRef.current += 1;
    setProject((current) => ({
      ...current,
      outline: { ...(current.outline || {}), [field]: value }
    }));
    setProjectDirtyState(true);
    setSaveState("pending");
    setError("");
  }

  function updateMemory(nextMemory, nextHistory) {
    projectRevisionRef.current += 1;
    setProject((current) => ({
      ...current,
      memory: (nextMemory || []).map(normalizeMemoryEntry),
      ...(Array.isArray(nextHistory) ? { memoryHistory: normalizeMemoryHistory(nextHistory) } : {})
    }));
    setProjectDirtyState(true);
    setSaveState("pending");
    setError("");
  }

  function commitMemoryOperation(nextMemory, label, detail) {
    const before = (project.memory || []).map(normalizeMemoryEntry);
    const after = (nextMemory || []).map(normalizeMemoryEntry);
    updateMemory(after, normalizeMemoryHistory([
      {
        id: uid("memory-op"),
        label,
        detail,
        before,
        after,
        createdAt: new Date().toISOString(),
        actor: "user"
      },
      ...(project.memoryHistory || [])
    ]));
  }

  function updateSkills(nextSkills) {
    projectRevisionRef.current += 1;
    setProject((current) => ({ ...current, skills: nextSkills }));
    setProjectDirtyState(true);
    setSaveState("pending");
    setError("");
  }

  function updateChatMessages(updater) {
    projectRevisionRef.current += 1;
    setProject((current) => {
      const currentMessages = Array.isArray(current.chatMessages) ? current.chatMessages : [];
      const nextMessages = typeof updater === "function" ? updater(currentMessages) : updater;
      return { ...current, chatMessages: nextMessages.slice(-30) };
    });
    setProjectDirtyState(true);
    setSaveState("pending");
    setError("");
  }

  function projectDetailsInput(snapshot) {
    return {
      title: snapshot.title,
      genre: snapshot.genre,
      style: snapshot.style,
      premise: snapshot.premise,
      seedContent: snapshot.seedContent,
      volumeCount: snapshot.volumeCount,
      chaptersPerVolume: snapshot.chaptersPerVolume,
      targetWords: snapshot.targetWords,
      outline: snapshot.outline || {},
      memory: snapshot.memory || [],
      memoryHistory: snapshot.memoryHistory || [],
      skills: snapshot.skills || [],
      chatMessages: snapshot.chatMessages || []
    };
  }

  async function persistGeneratedEndState(projectDocument, targetChapter, audit) {
    const updated = withChapterEndStateMemory(projectDocument, targetChapter, audit?.endStateSummary);
    if (updated === projectDocument) return projectDocument;
    return normalizeProjectDocument(await saveProjectDetails(
      updated.id,
      auth.user.id,
      projectDetailsInput(updated)
    ));
  }

  async function persistProject(snapshot = project, revision = projectRevisionRef.current) {
    setSaveState("saving");
    return enqueueWrite(async () => {
      try {
        const saved = await saveProjectDetails(snapshot.id, auth.user.id, projectDetailsInput(snapshot));
        if (revision === projectRevisionRef.current) {
          const normalized = normalizeProjectDocument(saved);
          setProject((current) => ({
            ...current,
            title: normalized.title,
            genre: normalized.genre,
            style: normalized.style,
            premise: normalized.premise,
            seedContent: normalized.seedContent,
            volumeCount: normalized.volumeCount,
            chaptersPerVolume: normalized.chaptersPerVolume,
            targetWords: normalized.targetWords,
            outline: normalized.outline,
            memory: normalized.memory,
            memoryHistory: normalized.memoryHistory,
            skills: normalized.skills,
            chatMessages: normalized.chatMessages,
            updatedAt: normalized.updatedAt || current.updatedAt
          }));
          setProjectDirtyState(false);
        }
        setSaveStateFromDirty();
        return true;
      } catch (saveError) {
        setSaveState("error");
        setError(readError(saveError));
        return false;
      }
    });
  }

  async function saveCurrentWork() {
    if (saveState === "saving") return;
    setError("");
    const chapterSaved = chapter ? await persistChapter(project, chapter.id, revisionRef.current) : true;
    if (!chapterSaved) return;
    if (projectDirtyRef.current) await persistProject(project, projectRevisionRef.current);
  }

  async function saveBeforeProjectChange() {
    if (busyAction) {
      setError("当前有 AI 任务正在运行，请等待完成后再切换作品。");
      return false;
    }
    setError("");
    if (chapterDirtyRef.current && !(await persistChapter(project, activeChapterId, revisionRef.current))) return false;
    if (projectDirtyRef.current && !(await persistProject(project, projectRevisionRef.current))) return false;
    return true;
  }

  function openProjectDocument(document, view = activeView) {
    const normalized = normalizeProjectDocument(document);
    window.clearTimeout(saveTimerRef.current);
    window.clearTimeout(projectSaveTimerRef.current);
    revisionRef.current += 1;
    projectRevisionRef.current += 1;
    setProject(normalized);
    setActiveChapterId(normalized.chapters[0]?.id || "");
    setActiveView(view);
    setWriteMode("append");
    setMemoryDrafts([]);
    setContextPreviewOpen(false);
    setChapterDirtyState(false);
    setProjectDirtyState(false);
    setSaveState("saved");
    setError("");
  }

  async function refreshWriterWorkspace() {
    const nextWorkspace = await loadWorkspace(auth.user.id);
    onWorkspaceChange?.(nextWorkspace);
    return nextWorkspace;
  }

  async function switchProjectFromRail(projectSummary) {
    if (!projectSummary || projectSummary.id === project.id || workspaceBusy) return;
    if (!(await saveBeforeProjectChange())) return;
    setWorkspaceBusy("switch");
    try {
      const document = await loadProject(projectSummary.id, auth.user.id);
      openProjectDocument(document, activeView);
      await refreshWriterWorkspace().catch(() => undefined);
    } catch (switchError) {
      setError(readError(switchError));
    } finally {
      setWorkspaceBusy("");
    }
  }

  async function importProjectFromRail() {
    if (workspaceBusy) return;
    if (!(await saveBeforeProjectChange())) return;
    setWorkspaceBusy("import");
    try {
      const imported = await importProject(auth.user.id);
      if (!imported) return;
      await refreshWriterWorkspace();
      const document = await loadProject(imported.id, auth.user.id);
      openProjectDocument(document, "write");
    } catch (importError) {
      setError(readError(importError));
    } finally {
      setWorkspaceBusy("");
    }
  }

  async function createProjectFromRail(input) {
    if (!(await saveBeforeProjectChange())) throw new Error("当前作品保存失败，已取消切换。");
    setWorkspaceBusy("create");
    try {
      const created = await createProject(input, auth.user.id);
      await refreshWriterWorkspace();
      const document = await loadProject(created.id, auth.user.id);
      openProjectDocument(document, "write");
      setNewProjectOpen(false);
    } finally {
      setWorkspaceBusy("");
    }
  }

  async function enqueueProjectGeneration(projectSummary, limitValue = 5) {
    const limit = Math.min(50, Math.max(1, Number(limitValue) || 5));
    if (!projectSummary?.id) return;
    if (projectSummary.id === project.id && !(await saveBeforeProjectChange())) return;
    setWorkspaceBusy("queue");
    setQueueNotice("");
    try {
      const targetProject = normalizeProjectDocument(projectSummary.id === project.id ? project : await loadProject(projectSummary.id, auth.user.id));
      const queuedChapterIds = new Set(
        generationQueueRef.current.jobs
          .filter((job) => job.projectId === targetProject.id && ["waiting", "running", "paused"].includes(job.status))
          .map((job) => job.chapterId)
      );
      const chapters = targetProject.chapters
        .filter((item) => !String(item.content || "").trim() && !queuedChapterIds.has(item.id))
        .sort((a, b) => Number(a.number) - Number(b.number))
        .slice(0, limit);
      if (!chapters.length) {
        setQueueNotice(`《${targetProject.title}》没有可加入队列的空章节。`);
        return;
      }
      const now = new Date().toISOString();
      const jobs = chapters.map((item) => normalizeGenerationJob({
        id: uid("job"),
        projectId: targetProject.id,
        projectTitle: targetProject.title,
        chapterId: item.id,
        chapterNumber: item.number,
        chapterTitle: item.title,
        mode: "chapter",
        status: "waiting",
        createdAt: now,
        updatedAt: now
      }));
      commitGenerationQueue((queue) => ({ ...queue, jobs: [...queue.jobs, ...jobs] }));
      setQueueNotice(`已加入《${targetProject.title}》${jobs.length} 个章节到后台队列。`);
    } catch (queueError) {
      setQueueNotice(`加入队列失败：${readError(queueError)}`);
    } finally {
      setWorkspaceBusy("");
    }
  }

  function pauseProjectQueue(projectId) {
    commitGenerationQueue((queue) => ({
      ...queue,
      jobs: queue.jobs.map((job) => job.projectId === projectId && job.status === "waiting" ? { ...job, status: "paused", updatedAt: new Date().toISOString() } : job)
    }));
  }

  function resumeProjectQueue(projectId) {
    commitGenerationQueue((queue) => ({
      ...queue,
      jobs: queue.jobs.map((job) => job.projectId === projectId && job.status === "paused" ? { ...job, status: "waiting", updatedAt: new Date().toISOString() } : job)
    }));
  }

  function stopProjectQueue(projectId) {
    commitGenerationQueue((queue) => ({
      ...queue,
      jobs: queue.jobs.map((job) => job.projectId === projectId && ["waiting", "paused", "failed"].includes(job.status) ? { ...job, status: "stopped", updatedAt: new Date().toISOString() } : job)
    }));
  }

  function retryProjectQueue(projectId) {
    commitGenerationQueue((queue) => ({
      ...queue,
      jobs: queue.jobs.map((job) => job.projectId === projectId && job.status === "failed" ? { ...job, status: "waiting", error: "", finishedAt: "", updatedAt: new Date().toISOString() } : job)
    }));
  }

  function clearFinishedGenerationJobs() {
    commitGenerationQueue((queue) => ({
      ...queue,
      jobs: queue.jobs.filter((job) => !["done", "stopped"].includes(job.status))
    }));
  }

  function updateQueueConcurrency(value) {
    commitGenerationQueue((queue) => ({ ...queue, concurrency: Math.min(2, Math.max(1, Number(value) || 1)) }));
  }

  useEffect(() => {
    if (!chapterDirty || !chapter) return undefined;
    window.clearTimeout(saveTimerRef.current);
    const snapshot = project;
    const chapterId = chapter.id;
    const revision = revisionRef.current;
    saveTimerRef.current = window.setTimeout(() => {
      persistChapter(snapshot, chapterId, revision);
    }, 900);
    return () => window.clearTimeout(saveTimerRef.current);
  }, [chapterDirty, project, chapter]);

  useEffect(() => {
    if (!projectDirty) return undefined;
    window.clearTimeout(projectSaveTimerRef.current);
    const snapshot = project;
    const revision = projectRevisionRef.current;
    projectSaveTimerRef.current = window.setTimeout(() => {
      persistProject(snapshot, revision);
    }, 900);
    return () => window.clearTimeout(projectSaveTimerRef.current);
  }, [projectDirty, project]);

  async function selectChapter(nextId) {
    if (nextId === activeChapterId) return;
    if (chapterDirty && !(await persistChapter())) return;
    setActiveChapterId(nextId);
  }

  async function selectView(nextView) {
    if (nextView === activeView) return;
    if (chapterDirty && !(await persistChapter())) return;
    if (projectDirty && !(await persistProject())) return;
    setActiveView(nextView);
  }

  async function handleAddChapter() {
    if (chapterDirty && !(await persistChapter())) return;
    if (projectDirty && !(await persistProject())) return;
    try {
      const next = await addChapter(project.id, auth.user.id);
      setProject(next);
      setActiveChapterId(next.chapters[next.chapters.length - 1]?.id || "");
      setChapterDirtyState(false);
      setSaveState("saved");
    } catch (addError) {
      setError(readError(addError));
    }
  }

  async function handleDeleteChapter() {
    if (!chapter) return;
    const confirmed = window.confirm(`确定删除《${chapter.title || `第 ${chapter.number} 章`}》吗？\n\n章节会移入这部小说的 backups/deleted-chapters 目录。`);
    if (!confirmed) return;
    if (chapterDirty && !(await persistChapter())) return;
    try {
      const next = await deleteChapter(project.id, auth.user.id, chapter.id);
      setProject(next);
      setActiveChapterId(next.chapters[0]?.id || "");
      setChapterDirtyState(false);
      setSaveState("saved");
    } catch (deleteError) {
      setError(readError(deleteError));
    }
  }

  async function generateCurrentChapter(instruction = "生成或续写当前章节正文。") {
    if (!chapter || busyAction) return;
    setBusyAction("generate");
    setError("");
    try {
      const current = String(chapter.content || "").trimEnd();
      const prefix = writeMode === "replace" || !current ? "" : `${current}\n\n`;
      const modeInstruction = prefix
        ? `${instruction}\n当前写入方式是追加：只能从当前正文末尾继续写新的后续内容，不得从本章开头重写，也不得重复已经发生的事件。`
        : `${instruction}\n当前写入方式是覆盖：生成完整本章正文，替换编辑器中的旧正文。`;
      const generated = await generateNaturalChapter(project, chapter, modeInstruction, {
        prefix,
        stream: true,
        onStage: setQueueNotice
      });
      updateChapter("content", generated.text);
      if (!chapter.summary) updateChapter("summary", generated.audit.endStateSummary || trimPromptText(generated.text, 220));
      if (generated.audit.endStateSummary) {
        const withEndState = withChapterEndStateMemory(project, chapter, generated.audit.endStateSummary);
        updateMemory(withEndState.memory, project.memoryHistory || []);
      }
      setQueueNotice("自然化正文已通过上下文、目标和摘要审核。");
    } catch (generateError) {
      setError(readError(generateError));
    } finally {
      setBusyAction("");
    }
  }

  async function syncChaptersFromOutline(limitValue) {
    if (busyAction) return;
    if (chapterDirty && !(await persistChapter())) return;
    if (projectDirty && !(await persistProject())) return;
    const chapterPlan = String(project.outline?.chapterPlan || "").trim();
    if (!chapterPlan) {
      setError("请先在本地章节计划中写明章节安排，再让 AI 补齐章节。");
      return;
    }
    const limit = Math.min(10, Math.max(1, Number(limitValue) || 5));
    const sections = chapterPlanSections(chapterPlan);
    const sectionsByNumber = new Map(sections.map((entry) => [entry.number, entry]));
    const entries = parseChapterPlanEntries(chapterPlan);
    const entriesByNumber = new Map(entries.map((entry) => [entry.number, entry]));
    const existingNumbers = new Set(project.chapters.map((item) => Number(item.number)));
    const plannedNumbers = new Set(entries.map((entry) => Number(entry.number)));
    const plannedTotal = Math.max(Number(project.volumeCount || 0) * Number(project.chaptersPerVolume || 0), ...plannedNumbers, 0);
    const missingEntries = entries.filter((entry) => !existingNumbers.has(Number(entry.number)));
    const requestedNumbers = (missingEntries.length
      ? missingEntries.map((entry) => entry.number)
      : Array.from({ length: plannedTotal }, (_, index) => index + 1).filter((number) => !existingNumbers.has(number)))
      .slice(0, limit);
    if (!requestedNumbers.length) {
      setError("本地章节计划对应的章节已经全部创建。");
      return;
    }
    setBusyAction("syncChapters");
    setError("");
    try {
      const chapterPlanSource = requestedNumbers
        .map((number) => sectionsByNumber.get(number)?.source || entriesByNumber.get(number)?.source || "")
        .filter(Boolean)
        .join("\n\n") || trimPromptText(chapterPlan, 18_000);
      const existingChapterText = [...project.chapters]
        .sort((a, b) => Number(a.number) - Number(b.number))
        .map((item) => `第${item.number}章《${item.title || "未命名"}》`)
        .join("、");
      let streamedText = "";
      const result = await generateTextStream({
        prompt: [
          "你是中文长篇小说的章节策划编辑。只分析下面提供的本地章节计划，为指定的缺失章节生成可保存的章节骨架。",
          "不得自行新增章节范围、不得修改已创建章节、不得脱离本地章节计划扩写新剧情。",
          "只返回 JSON，不要 Markdown 或解释。格式必须是：{\"chapters\":[{\"number\":1,\"title\":\"章节标题\",\"goal\":\"本章目标\",\"summary\":\"本章摘要\"}]}。",
          "所有文字使用中文，number 必须严格属于本次指定章节编号。",
          `本次指定章节编号：${requestedNumbers.join("、")}`,
          `已创建章节：${existingChapterText || "无"}`,
          "本地章节计划：",
          chapterPlanSource
        ].join("\n")
      }, (delta) => {
        streamedText += delta;
      });
      const blueprints = aiChapterBlueprints(parseJsonFromAiText(result.text || streamedText), {
        existingNumbers,
        plannedNumbers,
        plannedTotal,
        limit
      });
      if (!blueprints.length) throw new Error("AI 未返回可用的缺失章节骨架，请检查本地章节计划格式后重试。");
      let nextProject = project;
      for (const entry of blueprints) {
        const added = await addChapter(nextProject.id, auth.user.id, entry.title);
        const addedChapter = added.chapters[added.chapters.length - 1];
        nextProject = await saveChapter(added.id, auth.user.id, {
          ...addedChapter,
          number: entry.number,
          title: entry.title,
          goal: entry.goal,
          summary: entry.summary,
          content: ""
        });
      }
      setProject(normalizeProjectDocument(nextProject));
      setActiveChapterId(nextProject.chapters.find((item) => Number(item.number) === blueprints[0].number)?.id || activeChapterId);
      setChapterDirtyState(false);
      setProjectDirtyState(false);
      setSaveState("saved");
      setQueueNotice(`AI 已按本地章节计划补齐 ${blueprints.length} 章骨架。`);
    } catch (syncError) {
      setError(readError(syncError));
    } finally {
      setBusyAction("");
    }
  }

  async function generateChapterQueue(limitValue) {
    if (busyAction || batch.running) return;
    if (chapterDirty && !(await persistChapter())) return;
    if (projectDirty && !(await persistProject())) return;
    const limit = Math.min(50, Math.max(1, Number(limitValue) || 5));
    const queue = project.chapters
      .filter((item) => !String(item.content || "").trim())
      .sort((a, b) => Number(a.number) - Number(b.number))
      .slice(0, limit);
    if (!queue.length) {
      setError("没有待生成的空章节。");
      return;
    }
    stopBatchRef.current = false;
    setBatch({ running: true, done: 0, total: queue.length, phase: "自动生成后续章节", current: "" });
    setBusyAction("queue");
    setError("");
    try {
      let nextProject = project;
      for (let index = 0; index < queue.length; index += 1) {
        if (stopBatchRef.current) break;
        const target = nextProject.chapters.find((item) => item.id === queue[index].id);
        if (!target) continue;
        setBatch({ running: true, done: index, total: queue.length, phase: "自动生成后续章节", current: `第 ${target.number} 章 ${target.title || ""}` });
        const generated = await generateNaturalChapter(
          nextProject,
          target,
          "请直接生成自然化的完整本章正文，严格完成本章目标和摘要，并为下一章留下可连续承接的状态。",
          {
            stream: true,
            onStage: (stage) => setBatch({ running: true, done: index, total: queue.length, phase: stage, current: `第 ${target.number} 章 ${target.title || ""}` })
          }
        );
        const text = generated.text;
        nextProject = await saveChapter(nextProject.id, auth.user.id, {
          ...target,
          content: text,
          summary: target.summary || generated.audit.endStateSummary || trimPromptText(text, 220)
        });
        nextProject = await persistGeneratedEndState(normalizeProjectDocument(nextProject), target, generated.audit);
        setProject(normalizeProjectDocument(nextProject));
        setBatch({ running: true, done: index + 1, total: queue.length, phase: "自动生成后续章节", current: `已完成第 ${target.number} 章` });
      }
      setSaveState("saved");
    } catch (queueError) {
      setError(readError(queueError));
    } finally {
      setBusyAction("");
      setBatch((current) => ({ ...current, running: false, phase: stopBatchRef.current ? "已停止" : "已完成" }));
      stopBatchRef.current = false;
    }
  }

  function stopChapterQueue() {
    stopBatchRef.current = true;
  }

  async function extractMemoryFromChapter() {
    if (busyAction) return;
    if (!chapter?.content?.trim()) {
      setError("正文为空，无法提取记忆。");
      return;
    }
    setBusyAction("extractMemory");
    setError("");
    try {
      const result = await generateText({
        prompt: buildMemoryExtractionPrompt(project, chapter)
      });
      const drafts = parseMemoryExtractionResponse(result.text, chapter, project.memory || []);
      if (!drafts.length) {
        throw new Error("模型没有提取到可存入的剧情记忆。");
      }
      setMemoryDrafts(drafts);
      setError("");
    } catch (extractError) {
      setError(`提取记忆失败：${readError(extractError)}`);
    } finally {
      setBusyAction("");
    }
  }

  function saveMemoryDraft(draftId) {
    const draft = memoryDrafts.find((item) => item.id === draftId);
    if (!draft) return;
    if (draft.action === "ignore") {
      setMemoryDrafts((current) => current.filter((item) => item.id !== draftId));
      return;
    }
    const result = applyMemoryDrafts(project.memory || [], [draft]);
    commitMemoryOperation(result.memory, "应用章节记忆建议", `应用「${draft.name || "未命名记忆"}」，新建 ${result.created} 条，更新 ${result.updated} 条，合并 ${result.merged} 组。`);
    setMemoryDrafts((current) => current.filter((item) => item.id !== draftId));
  }

  function saveAllMemoryDrafts() {
    if (!memoryDrafts.length) return;
    if (!memoryDrafts.some((draft) => draft.action !== "ignore")) {
      setMemoryDrafts([]);
      return;
    }
    const result = applyMemoryDrafts(project.memory || [], memoryDrafts);
    commitMemoryOperation(result.memory, "批量应用章节记忆建议", `处理 ${memoryDrafts.length} 条候选，新建 ${result.created} 条，更新 ${result.updated} 条，合并 ${result.merged} 组，忽略 ${result.ignored} 条。`);
    setMemoryDrafts([]);
  }

  function discardMemoryDraft(draftId) {
    setMemoryDrafts((current) => current.filter((item) => item.id !== draftId));
  }

  async function copyCurrentPrompt() {
    if (!chapter) return;
    try {
      await copyText(buildContextPrompt(project, chapter));
    } catch {
      setError("复制失败，请检查系统剪贴板权限。");
    }
  }

  async function exportProjectBackup() {
    try {
      const saved = await downloadTextFile(`${safeDownloadName(project.title)}-${dateStamp()}-完整备份.json`, JSON.stringify(projectBackupPayload(project), null, 2));
      if (saved) setQueueNotice("完整备份已保存到本机。");
    } catch (exportError) {
      setError(`导出完整备份失败：${readError(exportError)}`);
    }
  }

  async function exportProjectMarkdown() {
    try {
      const saved = await downloadTextFile(`${safeDownloadName(project.title)}-${dateStamp()}.md`, buildMarkdown(project), "text/markdown;charset=utf-8");
      if (saved) setQueueNotice("Markdown 已保存到本机。");
    } catch (exportError) {
      setError(`导出 Markdown 失败：${readError(exportError)}`);
    }
  }

  async function inferOutline() {
    if (busyAction) return;
    setBusyAction("outline");
    setError("");
    try {
      let streamedText = "";
      const result = await generateTextStream({
        prompt: [
          "请根据下面的新书资料推理一版长篇小说大纲。",
          "只返回 JSON，不要 Markdown，不要解释。JSON 字段必须包含 synopsis, mainArc, actPlan, chapterPlan, foreshadowPlan。",
          "所有内容和嵌套对象字段必须使用中文；伏笔条目使用“铺垫”“回收”“埋设章节”，不要输出 placement、setup、payoff 等英文键。",
          "",
          `小说名：${project.title}`,
          `题材：${project.genre}`,
          `风格：${project.style}`,
          `卷数：${project.volumeCount}`,
          `每卷章数：${project.chaptersPerVolume}`,
          `每章目标字数：${project.targetWords}`,
          `核心设定：${project.premise}`,
          `预设内容：${project.seedContent}`
        ].join("\n")
      }, (delta) => {
        streamedText += delta;
      });
      const jsonText = String(result.text || streamedText || "").replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const match = jsonText.match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(match ? match[0] : jsonText);
      projectRevisionRef.current += 1;
      setProject((current) => ({ ...current, outline: normalizeOutline(parsed) }));
      setProjectDirtyState(true);
      setSaveState("pending");
    } catch (outlineError) {
      setError(readError(outlineError));
    } finally {
      setBusyAction("");
    }
  }

  async function sendAssistantMessage(text) {
    const prompt = String(text || "").trim();
    if (!prompt || busyAction) return false;
    const userMessage = { id: uid("chat"), role: "user", content: prompt, createdAt: Date.now() };
    updateChatMessages((messages) => [...messages, userMessage]);
    setBusyAction("chat");
    setError("");
    try {
      const recentChat = [...(project.chatMessages || []), userMessage]
        .slice(-10)
        .map((message) => `${message.role === "assistant" ? "文灵" : "用户"}：${message.content}`)
        .join("\n");
      const result = await generateText({
        prompt: [
          buildContextPrompt(project, chapter, "作为文灵助手，回答用户的创作问题；需要正文片段时可以直接写片段。"),
          "",
          "最近对话：",
          recentChat,
          "",
          `用户最新问题：${prompt}`
        ].join("\n")
      });
      updateChatMessages((messages) => [...messages, { id: uid("chat"), role: "assistant", content: String(result.text || "").trim(), createdAt: Date.now() }]);
      return true;
    } catch (chatError) {
      updateChatMessages((messages) => [...messages, { id: uid("chat"), role: "assistant", content: `生成失败：${readError(chatError)}`, createdAt: Date.now() }]);
      setError(readError(chatError));
      return false;
    } finally {
      setBusyAction("");
    }
  }

  function clearAssistantChat() {
    updateChatMessages([]);
  }

  function writeLastAssistantToChapter() {
    const last = [...(project.chatMessages || [])]
      .reverse()
      .find((message) => message.role === "assistant" && message.content?.trim() && !message.content.trim().startsWith("生成失败："));
    if (!chapter || !last) return;
    const current = String(chapter.content || "").trimEnd();
    updateChapter("content", `${current}${current ? "\n\n" : ""}${last.content.trim()}`);
  }

  async function handleBack() {
    if (!(await saveBeforeProjectChange())) return;
    onBack();
  }

  return (
    <div className="writer-shell">
      <header className="writer-topbar">
        <button className="icon-label-button writer-back" onClick={handleBack}><ArrowLeft size={17} />全部作品</button>
        <div className="writer-project-title"><BookOpen size={17} /><strong>{project.title}</strong><span>{project.genre || "未设置题材"}</span></div>
        <div className="writer-tabs" role="tablist" aria-label="本地写作视图"><button className={activeView === "write" ? "active" : ""} onClick={() => selectView("write")}>章节</button><button className={activeView === "outline" ? "active" : ""} onClick={() => selectView("outline")}>大纲</button><button className={activeView === "memory" ? "active" : ""} onClick={() => selectView("memory")}>记忆库</button><button className={activeView === "skills" ? "active" : ""} onClick={() => selectView("skills")}>Skill</button><button className={activeView === "tools" ? "active" : ""} onClick={() => selectView("tools")}>助手</button></div>
        <button className="icon-label-button compact writer-ai-button" onClick={() => setAiDialogOpen(true)} disabled={!chapter}><Sparkles size={15} />AI 续写</button>
        <div className={`writer-save-state ${saveState}`}>
          {saveState === "saving" ? <LoaderCircle className="spin" size={15} /> : saveState === "error" ? <CircleHelp size={15} /> : <Check size={15} />}
          {saveState === "saving" ? "正在保存" : saveState === "pending" ? "等待保存" : saveState === "error" ? "保存失败" : "已保存到本机"}
          <button className="icon-label-button compact" onClick={() => activeView === "write" ? persistChapter() : persistProject()} disabled={(activeView === "write" && !chapter) || saveState === "saving"}><Save size={15} />保存</button>
        </div>
      </header>

      <div className={projectRailCollapsed ? "writer-layout project-rail-collapsed" : "writer-layout"}>
        <ProjectTaskRail
          projects={projectSummaries}
          currentProject={project}
          busy={Boolean(workspaceBusy || busyAction)}
          generationQueue={generationQueue}
          queueNotice={queueNotice}
          atProjectLimit={atProjectLimit}
          projectLimit={projectLimit}
          onBack={handleBack}
          onOpenAssistant={() => setActiveView("tools")}
          onNewProject={() => setNewProjectOpen(true)}
          onSwitchProject={switchProjectFromRail}
          onEnqueueProject={enqueueProjectGeneration}
          onPauseProject={pauseProjectQueue}
          onResumeProject={resumeProjectQueue}
          onStopProject={stopProjectQueue}
          onRetryProject={retryProjectQueue}
          onClearFinishedJobs={clearFinishedGenerationJobs}
          onConcurrencyChange={updateQueueConcurrency}
          onImportProject={importProjectFromRail}
          onExportBackup={exportProjectBackup}
          onExportMarkdown={exportProjectMarkdown}
          onOpenSettings={() => setActiveView("settings")}
          collapsed={projectRailCollapsed}
          onToggleCollapsed={() => setProjectRailCollapsed((value) => !value)}
        />
        <aside className="chapter-rail">
          <div className="chapter-rail-head"><div><span>章节</span><strong>{project.chapters.length}</strong></div><button className="icon-button" onClick={handleAddChapter} title="新增章节"><Plus size={17} /></button></div>
          <div className="chapter-rail-list">
            {project.chapters.map((item) => (
              <button className={item.id === chapter?.id ? "chapter-nav-item active" : "chapter-nav-item"} key={item.id} onClick={() => selectChapter(item.id)}>
                <span>第 {item.number} 章</span>
                <strong>{item.title || "未命名章节"}</strong>
              </button>
            ))}
          </div>
        </aside>

        <main className="writer-editor">
          <section className="writer-view" hidden={activeView !== "outline"}>
            <OutlineEditor project={project} busy={busyAction === "outline"} onProjectChange={updateProjectField} onOutlineChange={updateOutlineField} onInferOutline={inferOutline} />
          </section>
          <section className="writer-view" hidden={activeView !== "memory"}>
            <MemoryEditor
              memory={project.memory || []}
              memoryHistory={project.memoryHistory || []}
              onChange={updateMemory}
            />
          </section>
          <section className="writer-view" hidden={activeView !== "skills"}>
            <SkillEditor skills={project.skills || []} onChange={updateSkills} />
          </section>
          <section className="writer-view" hidden={activeView !== "tools"}>
            <WriterAssistantPanel
              project={project}
              chapter={chapter}
              busy={busyAction === "chat"}
              onOpenView={selectView}
              onOpenAi={() => setAiDialogOpen(true)}
              onSummaryChange={(value) => updateChapter("summary", value)}
              onSendMessage={sendAssistantMessage}
              onClearChat={clearAssistantChat}
              onWriteLast={writeLastAssistantToChapter}
            />
          </section>
          <section className="writer-view" hidden={activeView !== "settings"}>
            <ApiSettingsPanel userId={auth.user.id} />
          </section>
          <section className="writer-view" hidden={activeView !== "write"}>
            {chapter ? (
              <>
                <ChapterBatchPanel
                  project={project}
                  chapters={project.chapters}
                  batch={batch}
                  busy={Boolean(busyAction)}
                  onSyncChapters={syncChaptersFromOutline}
                  onGenerateQueue={generateChapterQueue}
                  onStopQueue={stopChapterQueue}
                />
                <div className="chapter-editor-heading">
                  <label className="chapter-number-field"><span>章节</span><input type="number" min="1" value={chapter.number} onChange={(event) => updateChapter("number", Number(event.target.value) || 1)} /></label>
                  <label className="chapter-title-field"><span>章节标题</span><input value={chapter.title} onChange={(event) => updateChapter("title", event.target.value)} placeholder="输入章节标题" /></label>
                  <label className="chapter-write-mode"><span>写入方式</span><select value={writeMode} onChange={(event) => setWriteMode(event.target.value)}><option value="replace">覆盖正文</option><option value="append">追加到末尾</option></select></label>
                  <button className="icon-button destructive" onClick={handleDeleteChapter} title="删除本章"><Trash2 size={17} /></button>
                </div>
                <label className="chapter-field"><span>本章目标</span><textarea rows="2" value={chapter.goal} onChange={(event) => updateChapter("goal", event.target.value)} placeholder="这章要推动什么情节？" /></label>
                <label className="chapter-field"><span>本章摘要</span><textarea rows="2" value={chapter.summary} onChange={(event) => updateChapter("summary", event.target.value)} placeholder="写下本章已经发生的关键事实，后续生成会带入上下文。" /></label>
                <label className="chapter-field chapter-content-field"><span>正文</span><textarea value={chapter.content} onChange={(event) => updateChapter("content", event.target.value)} placeholder="开始写作..." /></label>
                <div className="writer-command-bar">
                  <button className="primary-button" onClick={() => generateCurrentChapter()} disabled={Boolean(busyAction)}>{busyAction === "generate" ? <LoaderCircle className="spin" size={16} /> : <WandSparkles size={16} />}生成本章</button>
                  <button className="primary-button save-now-button" onClick={saveCurrentWork} disabled={saveState === "saving" || Boolean(busyAction)}>{saveState === "saving" ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />}{saveState === "saving" ? "正在保存" : "保存"}</button>
                  <button className="icon-label-button" onClick={extractMemoryFromChapter} disabled={Boolean(busyAction)}>{busyAction === "extractMemory" ? <LoaderCircle className="spin" size={16} /> : <Brain size={16} />}{busyAction === "extractMemory" ? "正在提取" : "从本章提取记忆"}</button>
                </div>
                <MemoryDraftPanel drafts={memoryDrafts} memory={project.memory || []} onSave={saveMemoryDraft} onSaveAll={saveAllMemoryDrafts} onDiscard={discardMemoryDraft} />
                {error ? <div className="writer-error">{error}</div> : null}
              </>
            ) : (
              <section className="writer-empty"><FileText size={28} /><h2>还没有章节</h2><p>新增一个章节后，就可以开始在本地写作。</p><button className="primary-button" onClick={handleAddChapter}><Plus size={17} />新增章节</button></section>
            )}
          </section>
        </main>

        <aside className="writer-context">
          <section>
            <span className="context-kicker">小说设定</span>
            <h2>{project.title}</h2>
            <dl><div><dt>题材</dt><dd>{project.genre || "未设置"}</dd></div><div><dt>风格</dt><dd>{project.style || "未设置"}</dd></div></dl>
          </section>
          <section>
            <span className="context-kicker">核心设定</span>
            <p>{project.premise || "尚未填写核心设定。"}</p>
          </section>
          <section>
            <span className="context-kicker">本章摘要</span>
            <textarea value={chapter?.summary || ""} onChange={(event) => updateChapter("summary", event.target.value)} placeholder="写下本章已发生的内容，后续可用于生成上下文。" disabled={!chapter} />
          </section>
          <section>
            <span className="context-kicker">实际上下文记忆</span>
            <div className="context-memory-count"><strong>{contextMemory.length}</strong><span>条</span></div>
            {contextMemory.length ? (
              <div className="context-memory-list">
                {contextMemory.map((entry) => (
                  <article key={entry.id}>
                    <div><span>{entry.contextReason}</span><strong>{entry.name || "未命名记忆"}</strong></div>
                    <p>{entry.meta ? `${entry.meta}；` : ""}{trimPromptText(entry.summary, 150)}</p>
                  </article>
                ))}
              </div>
            ) : <p>当前没有会自动进入生成上下文的记忆。</p>}
          </section>
        </aside>
      </div>
      {aiDialogOpen && chapter ? <AiContinuationDialog project={project} chapter={chapter} userId={auth.user.id} onEnsureGenerationEntitlement={onEnsureGenerationEntitlement} onClose={() => setAiDialogOpen(false)} onInsert={(text) => {
        const current = chapter.content.trimEnd();
        updateChapter("content", current ? `${current}\n\n${text.trim()}` : text.trim());
        setAiDialogOpen(false);
      }} /> : null}
      {newProjectOpen ? <NewProjectDialog userId={auth.user.id} onEnsureGenerationEntitlement={onEnsureGenerationEntitlement} onClose={() => setNewProjectOpen(false)} onCreated={createProjectFromRail} /> : null}
    </div>
  );
}

function AiContinuationDialog({ project, chapter, userId, onEnsureGenerationEntitlement, onClose, onInsert }) {
  const [instruction, setInstruction] = useState("");
  const [generatedText, setGeneratedText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    setGeneratedText("");
    try {
      onEnsureGenerationEntitlement();
      let streamedText = "";
      const result = await generateLocalTextStream(userId, { prompt: buildContinuationPrompt(project, chapter, instruction) }, (delta) => {
        streamedText += delta;
        setGeneratedText(streamedText);
      });
      setGeneratedText(result.text || streamedText || "");
    } catch (generationError) {
      setError(readError(generationError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="ai-continuation-dialog" role="dialog" aria-modal="true" aria-labelledby="ai-continuation-title">
        <header className="dialog-header">
          <div><span className="panel-kicker">本地 AI 创作</span><h2 id="ai-continuation-title">自然化续写第 {chapter.number} 章</h2></div>
          <button className="icon-button" onClick={onClose} title="关闭" disabled={busy}>×</button>
        </header>
        <div className="ai-dialog-content">
          <label><span>本次要求</span><textarea rows="3" value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="例如：让主角在村口遇到一个意外的人，气氛克制，不要立刻揭开真相。" disabled={busy} /></label>
          <div className="ai-dialog-actions"><button className="primary-button" type="button" onClick={generate} disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}{busy ? "正在生成" : generatedText ? "重新生成" : "生成续写"}</button></div>
          {error ? <div className="form-error">{error}</div> : null}
          {generatedText ? <label className="ai-result"><span>生成结果</span><textarea value={generatedText} onChange={(event) => setGeneratedText(event.target.value)} disabled={busy} /></label> : null}
        </div>
        <footer className="dialog-actions"><button type="button" className="icon-label-button" onClick={onClose} disabled={busy}>取消</button><button className="primary-button" type="button" onClick={() => onInsert(generatedText)} disabled={busy || !generatedText.trim()}><Plus size={17} />插入正文</button></footer>
      </section>
    </div>
  );
}

function ChapterBatchPanel({ project, chapters, batch, busy, onSyncChapters, onGenerateQueue, onStopQueue }) {
  const [limit, setLimit] = useState("5");
  const plannedTotal = Number(project.volumeCount || 0) * Number(project.chaptersPerVolume || 0);
  const emptyChapters = chapters.filter((item) => !String(item.content || "").trim()).length;
  const generatedChapters = chapters.length - emptyChapters;
  const progress = batch.total ? Math.round((Number(batch.done || 0) / Number(batch.total || 1)) * 100) : 0;

  return (
    <section className="chapter-batch-panel" aria-label="自动写作流水线">
      <div className="chapter-batch-main">
        <div>
          <span className="panel-kicker">自动写作流水线</span>
          <h3>按大纲连续生成章节</h3>
          <p>先补齐章节骨架，再逐章生成经过连续性审核的自然化正文。</p>
        </div>
        <div className="chapter-batch-stats">
          <span><strong>{chapters.length}</strong> 章骨架</span>
          <span><strong>{generatedChapters}</strong> 章已写</span>
          <span><strong>{emptyChapters}</strong> 章待写</span>
          <span><strong>{plannedTotal || "-"}</strong> 章预设</span>
        </div>
      </div>
      <div className="chapter-batch-controls">
        <label><span>本次处理</span><input type="number" min="1" max="10" value={limit} onChange={(event) => setLimit(event.target.value)} disabled={batch.running} /></label>
        <div className="toolbar">
          <button className="icon-label-button compact" onClick={() => onSyncChapters(limit)} disabled={busy || batch.running}><WandSparkles size={15} />AI 按本地计划补齐章节</button>
          {batch.running ? (
            <button className="icon-label-button compact destructive" onClick={onStopQueue}>停止</button>
          ) : (
            <button className="primary-button compact" onClick={() => onGenerateQueue(limit)} disabled={busy || !emptyChapters}><WandSparkles size={15} />自然化生成后续章节</button>
          )}
        </div>
      </div>
      {(batch.running || batch.phase) ? (
        <div className="chapter-batch-progress">
          <div className="chapter-batch-progress-head"><span>{batch.phase || "准备中"}</span><span>{batch.done || 0}/{batch.total || 0}</span></div>
          <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
          {batch.current ? <p>{batch.current}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

function MemoryDraftPanel({ drafts, memory = [], onSave, onSaveAll, onDiscard }) {
  if (!drafts.length) return null;
  const memoryById = new Map((memory || []).map((entry) => [entry.id, entry]));
  const actionableCount = drafts.filter((draft) => draft.action !== "ignore").length;
  return (
    <section className="memory-draft-panel">
      <div className="memory-draft-head">
        <div>
          <span className="panel-kicker">记忆草稿</span>
          <h3>选择要加入记忆库的内容</h3>
        </div>
        <button className="primary-button compact" onClick={onSaveAll} disabled={!actionableCount}><Check size={15} />应用全部建议</button>
      </div>
      <div className="memory-draft-list">
        {drafts.map((draft) => {
          const targets = (draft.targetIds || []).map((id) => memoryById.get(id)).filter(Boolean);
          const targetText = targets.length ? `目标：${targets.map((entry) => entry.name || entry.id).join(" / ")}` : "";
          return (
            <article className={`memory-draft-card ${draft.action === "ignore" ? "muted" : ""}`} key={draft.id}>
              <div className="memory-draft-title">
                <span>{MEMORY_DRAFT_ACTION_LABEL[draft.action] || "新建"}</span>
                <strong>{draft.name || "未命名记忆"}</strong>
              </div>
              <small>第 {draft.chapter || "-"} 章 · {MEMORY_TYPE_LABEL[draft.type] || "记忆"} · {draft.meta || "剧情事实"} · {MEMORY_SCOPE_LABEL[draft.scope] || "近期"} · {MEMORY_IMPORTANCE_LABEL[draft.importance] || "普通"}</small>
              {targetText ? <small>{targetText}</small> : null}
              <p>{draft.summary}</p>
              {draft.reason ? <p className="memory-draft-reason">{draft.reason}</p> : null}
              <div className="memory-draft-actions">
                {draft.action !== "ignore" ? <button className="primary-button compact" onClick={() => onSave(draft.id)}><Plus size={15} />应用建议</button> : null}
                <button className="icon-label-button compact" onClick={() => onDiscard(draft.id)}><Trash2 size={15} />忽略</button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function normalizeCoreMemoryCandidates(items = []) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item, index) => normalizeMemoryEntry({
      id: item?.id || uid("core-memory"),
      type: item?.type || "event",
      scope: "core",
      importance: item?.importance || "critical",
      contextMode: "auto",
      selected: item?.selected !== false,
      name: String(item?.name || `核心记忆 ${index + 1}`).trim().slice(0, 28),
      chapter: "",
      meta: String(item?.meta || "新书核心设定").trim().slice(0, 42),
      summary: String(item?.summary || item?.description || "").trim().slice(0, 420),
      stage: "初始化",
      updatedAt: new Date().toISOString()
    }))
    .filter((entry) => entry.name && entry.summary)
    .slice(0, 12);
}

function ContextPreview({ prompt }) {
  return (
    <section className="context-preview-box">
      <div className="tools-section-head">
        <div><span className="panel-kicker">生成上下文</span><h3>本次提示词预览</h3></div>
        <span className="settings-pill">{prompt.length.toLocaleString()} 字符</span>
      </div>
      <pre>{prompt}</pre>
    </section>
  );
}

function SkillEditor({ skills, onChange }) {
  const [skillJson, setSkillJson] = useState("");

  function updateSkill(id, patch) {
    onChange(skills.map((skill) => skill.id === id ? { ...skill, ...patch } : skill));
  }

  function deleteSkill(id) {
    onChange(skills.filter((skill) => skill.id !== id));
  }

  function installSkill() {
    let parsed;
    try {
      parsed = JSON.parse(skillJson);
    } catch {
      window.alert("Skill JSON 格式不正确。");
      return;
    }
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const next = list
      .filter((item) => item?.name && item?.prompt)
      .map((item) => ({
        id: item.id || uid("skill"),
        name: String(item.name),
        type: String(item.type || "custom"),
        description: String(item.description || ""),
        prompt: String(item.prompt),
        enabled: item.enabled !== false
      }));
    if (!next.length) {
      window.alert("没有找到可安装的 Skill。");
      return;
    }
    onChange([...next, ...skills]);
    setSkillJson("");
  }

  return (
    <section className="skill-editor">
      <header className="memory-header">
        <div><span className="panel-kicker">本地 Skill 插件</span><h2>Skill 管理</h2><p>启用的 Skill 会进入章节生成、助手对话和上下文预览。</p></div>
        <button className="icon-label-button" onClick={() => setSkillJson(JSON.stringify({ name: "旧物驱动", type: "plot", description: "让已出现的道具推动情节。", prompt: "如果已选记忆里存在道具，请让至少一个道具在本章影响人物选择、行动路线或冲突结果。不要直接解释道具重要性，用使用过程体现。" }, null, 2))}><Tags size={17} />示例 Skill</button>
      </header>
      <div className="skill-layout">
        <section className="skill-list-panel">
          {skills.length ? skills.map((skill) => (
            <article className="skill-card-row" key={skill.id}>
              <label className="checkbox-field skill-check"><input type="checkbox" checked={skill.enabled !== false} onChange={(event) => updateSkill(skill.id, { enabled: event.target.checked })} /><span>{skill.name || "未命名 Skill"}</span></label>
              <span className="settings-pill">{skill.type || "skill"}</span>
              <p>{skill.description || skill.prompt}</p>
              <details>
                <summary>编辑提示词</summary>
                <textarea value={skill.prompt || ""} onChange={(event) => updateSkill(skill.id, { prompt: event.target.value })} />
              </details>
              <button className="icon-label-button compact destructive" onClick={() => deleteSkill(skill.id)}><Trash2 size={15} />删除</button>
            </article>
          )) : <div className="tool-empty-note">还没有安装 Skill。可以填入示例后安装。</div>}
        </section>
        <section className="skill-install-panel">
          <h3>安装 Skill JSON</h3>
          <textarea value={skillJson} onChange={(event) => setSkillJson(event.target.value)} placeholder='{"name":"短对白","type":"style","description":"让对白更短更有潜台词","prompt":"..."}' />
          <button className="primary-button" onClick={installSkill}><Plus size={17} />安装到本地作品</button>
        </section>
      </div>
    </section>
  );
}

function WriterAssistantPanel({ project, chapter, busy, onOpenView, onOpenAi, onSummaryChange, onSendMessage, onClearChat, onWriteLast }) {
  const [draft, setDraft] = useState("");
  const messages = project.chatMessages || [];
  const selectedMemory = selectedProjectMemories(project);
  const enabledSkills = enabledProjectSkills(project);
  const canWrite = messages.some((message) => message.role === "assistant" && !message.content?.trim().startsWith("生成失败："));

  async function send() {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    await onSendMessage(text);
  }

  return (
    <section className="assistant-workbench">
      <header className="writer-tools-header">
        <div>
          <span className="panel-kicker">文灵助手</span>
          <h2>围绕当前作品对话创作</h2>
          <p>助手会读取本地大纲、章节、记忆库和启用 Skill，回复可以一键写回正文。</p>
        </div>
        <div className="assistant-header-actions">
          <span className="settings-pill">{selectedMemory.length} 条记忆</span>
          <span className="settings-pill">{enabledSkills.length} 个 Skill</span>
          <button className="icon-label-button compact" onClick={() => onOpenView("write")}><FileText size={15} />回到写作</button>
          <button className="icon-label-button compact" onClick={onClearChat} disabled={busy || !messages.length}>清空对话</button>
        </div>
      </header>

      <section className="assistant-context-strip">
        <article><span>当前章节</span><strong>{chapter ? `第 ${chapter.number} 章 ${chapter.title || "未命名"}` : "未选择"}</strong></article>
        <article><span>章节摘要</span><textarea value={chapter?.summary || ""} onChange={(event) => onSummaryChange(event.target.value)} placeholder="补一段本章摘要，助手会更稳。" disabled={!chapter} /></article>
        <article><span>快捷动作</span><div className="assistant-quick-actions"><button className="primary-button compact" onClick={onOpenAi} disabled={!chapter || busy}><Sparkles size={15} />AI 续写</button><button className="icon-label-button compact" onClick={onWriteLast} disabled={!chapter || busy || !canWrite}><Plus size={15} />写入正文</button></div></article>
      </section>

      <main className="assistant-chat-messages" aria-label="文灵助手对话">
        {!messages.length ? (
          <div className="chatbot-empty">
            <MessageSquare size={24} />
            <strong>开始和文灵聊这一章。</strong>
            <span>可以让它讨论剧情、补人物动机、生成正文片段，或者按当前大纲和记忆继续写。</span>
          </div>
        ) : messages.map((message) => (
          <article className={`assistant-message ${message.role}`} key={message.id}>
            <span>{message.role === "assistant" ? "文灵" : "你"}</span>
            <p>{message.content}</p>
          </article>
        ))}
        {busy ? <article className="assistant-message assistant"><span>文灵</span><p>正在整理这一章的可写方向...</p></article> : null}
      </main>

      <footer className="assistant-compose">
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key === "Enter") send(); }} placeholder="输入创作指令，例如：让主角发现旧铜铃的新线索，写一段低解释感的正文。" />
        <button className="primary-button" onClick={send} disabled={busy || !draft.trim()}>{busy ? <LoaderCircle className="spin" size={17} /> : <MessageSquare size={17} />}发送</button>
      </footer>
    </section>
  );
}

function WriterToolsPanel({ project, chapter, onOpenView, onOpenAi, onSummaryChange }) {
  const selectedMemory = selectedProjectMemories(project);
  const chapters = project.chapters || [];
  const currentIndex = chapter ? chapters.findIndex((item) => item.id === chapter.id) : -1;
  const previousChapter = currentIndex > 0 ? chapters[currentIndex - 1] : null;
  const outline = project.outline || {};
  const totalWords = chapters.reduce((total, item) => total + countText(item.content), 0);
  const filledChapters = chapters.filter((item) => countText(item.content)).length;
  const currentWords = countText(chapter?.content);

  return (
    <section className="writer-tools-panel">
      <header className="writer-tools-header">
        <div>
          <span className="panel-kicker">本地创作工具</span>
          <h2>创作助手</h2>
          <p>围绕当前作品整理上下文、检查关键资料，并从这里进入续写。</p>
        </div>
        <button className="primary-button" onClick={onOpenAi} disabled={!chapter}><Sparkles size={17} />AI 续写当前章</button>
      </header>

      <section className="writer-tool-stats" aria-label="作品统计">
        <article><span>章节</span><strong>{chapters.length}</strong></article>
        <article><span>已写章节</span><strong>{filledChapters}</strong></article>
        <article><span>总字数</span><strong>{totalWords.toLocaleString()}</strong></article>
        <article><span>当前章</span><strong>{currentWords.toLocaleString()}</strong></article>
      </section>

      <div className="writer-tool-grid">
        <article className="writer-tool-section current-chapter-tool">
          <div className="tools-section-head">
            <div><span className="panel-kicker">当前章节</span><h3>{chapter ? `第 ${chapter.number} 章 ${chapter.title || "未命名章节"}` : "未选择章节"}</h3></div>
            <button className="icon-label-button compact" onClick={() => onOpenView("write")}><FileText size={15} />编辑正文</button>
          </div>
          <label><span>本章目标</span><textarea value={chapter?.goal || ""} readOnly placeholder="回到章节页填写本章目标。" /></label>
          <label><span>本章摘要</span><textarea value={chapter?.summary || ""} onChange={(event) => onSummaryChange(event.target.value)} placeholder="写下本章已发生的关键内容，后续生成会参考。" disabled={!chapter} /></label>
        </article>

        <article className="writer-tool-section">
          <div className="tools-section-head">
            <div><span className="panel-kicker">大纲上下文</span><h3>主线与章节规划</h3></div>
            <button className="icon-label-button compact" onClick={() => onOpenView("outline")}><BookOpen size={15} />打开大纲</button>
          </div>
          <div className="outline-preview-list">
            <PreviewBlock label="简介" value={outline.synopsis} />
            <PreviewBlock label="主线" value={outline.mainArc} />
            <PreviewBlock label="章节计划" value={outline.chapterPlan} />
          </div>
        </article>

        <article className="writer-tool-section">
          <div className="tools-section-head">
            <div><span className="panel-kicker">剧情记忆</span><h3>{selectedMemory.length} 条已纳入上下文</h3></div>
            <button className="icon-label-button compact" onClick={() => onOpenView("memory")}><Brain size={15} />管理记忆</button>
          </div>
          {selectedMemory.length ? (
            <div className="tool-memory-list">
              {selectedMemory.slice(0, 8).map((entry) => (
                <article key={entry.id}>
                  <div><span>{MEMORY_TYPE_LABEL[entry.type] || "记忆"}</span><strong>{entry.name || "未命名"}</strong></div>
                  <small>{MEMORY_SCOPE_LABEL[entry.scope] || "临时"} · 第 {entry.chapter || "-"} 章</small>
                  <p>{entry.summary || "暂无摘要"}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="tool-empty-note">还没有选中的剧情记忆。进入记忆库后勾选需要长期继承的人物、道具和事件。</div>
          )}
        </article>

        <article className="writer-tool-section">
          <div className="tools-section-head">
            <div><span className="panel-kicker">连续性检查</span><h3>生成前快速确认</h3></div>
          </div>
          <ul className="tool-checklist">
            <li className={outline.mainArc ? "ready" : ""}><Check size={14} />全书主线</li>
            <li className={chapter?.goal ? "ready" : ""}><Check size={14} />本章目标</li>
            <li className={previousChapter?.summary || previousChapter?.content ? "ready" : ""}><Check size={14} />上一章承接</li>
            <li className={selectedMemory.length ? "ready" : ""}><Check size={14} />已选剧情记忆</li>
          </ul>
        </article>
      </div>
    </section>
  );
}

function PreviewBlock({ label, value }) {
  return (
    <div className="preview-block">
      <span>{label}</span>
      <p>{value || "尚未填写"}</p>
    </div>
  );
}

function OutlineEditor({ project, busy, onProjectChange, onOutlineChange, onInferOutline }) {
  const outline = project.outline || {};
  return (
    <section className="outline-editor">
      <header className="outline-editor-head"><div><span className="panel-kicker">本地大纲</span><h2>小说设定与主线</h2><p>修改后自动保存在该小说目录的 `project.json` 与 `outline.json` 中。</p></div><button className="primary-button" onClick={onInferOutline} disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : <WandSparkles size={17} />}AI 推理大纲</button></header>
      <div className="outline-grid">
        <label><span>小说名称</span><input value={project.title} onChange={(event) => onProjectChange("title", event.target.value)} /></label>
        <label><span>题材</span><input value={project.genre} onChange={(event) => onProjectChange("genre", event.target.value)} placeholder="例如：乡村现实" /></label>
        <label><span>风格</span><input value={project.style} onChange={(event) => onProjectChange("style", event.target.value)} placeholder="例如：温暖生活感" /></label>
      </div>
      <div className="outline-grid volume-grid">
        <label><span>准备生成多少卷</span><input type="number" min="1" max="20" value={project.volumeCount || ""} onChange={(event) => onProjectChange("volumeCount", event.target.value)} /></label>
        <label><span>每卷大概多少章</span><input type="number" min="1" max="200" value={project.chaptersPerVolume || ""} onChange={(event) => onProjectChange("chaptersPerVolume", event.target.value)} /></label>
        <label><span>每章目标字数</span><input type="number" min="500" step="100" value={project.targetWords || ""} onChange={(event) => onProjectChange("targetWords", event.target.value)} /></label>
      </div>
      <label className="outline-wide"><span>核心设定</span><textarea value={project.premise} onChange={(event) => onProjectChange("premise", event.target.value)} placeholder="写下故事的核心设定、矛盾和人物处境。" /></label>
      <label className="outline-wide"><span>预设内容</span><textarea value={project.seedContent || ""} onChange={(event) => onProjectChange("seedContent", event.target.value)} placeholder="可以粘贴已手写样章、人物设定、世界观规则或文风样例。" /></label>
      <label className="outline-wide"><span>故事简介</span><textarea value={outline.synopsis || ""} onChange={(event) => onOutlineChange("synopsis", event.target.value)} placeholder="一句话或一段话说明这部小说讲什么。" /></label>
      <label className="outline-wide"><span>主线推进</span><textarea value={outline.mainArc || ""} onChange={(event) => onOutlineChange("mainArc", event.target.value)} placeholder="主角目标、主要冲突、阶段转折和最终走向。" /></label>
      <div className="outline-split">
        <label><span>阶段规划</span><textarea value={outline.actPlan || ""} onChange={(event) => onOutlineChange("actPlan", event.target.value)} placeholder="按卷或按阶段规划故事。" /></label>
        <label><span>章节规划</span><textarea value={outline.chapterPlan || ""} onChange={(event) => onOutlineChange("chapterPlan", event.target.value)} placeholder="记录章节节奏和关键事件。" /></label>
      </div>
      <label className="outline-wide"><span>伏笔与回收</span><textarea value={outline.foreshadowPlan || ""} onChange={(event) => onOutlineChange("foreshadowPlan", event.target.value)} placeholder="记录需要在后续章节回收的线索。" /></label>
    </section>
  );
}

function MemoryEditor({ memory, memoryHistory = [], onChange }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [markedIds, setMarkedIds] = useState([]);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const operationHistory = useMemo(() => normalizeMemoryHistory(memoryHistory), [memoryHistory]);
  const activeOperationCount = operationHistory.filter((record) => !record.undoneAt).length;
  const query = search.trim().toLowerCase();
  const localAnalysis = useMemo(() => analyzeMemoryEntries(memory), [memory]);
  const markedSet = useMemo(() => new Set(markedIds), [markedIds]);
  const filteredMemory = useMemo(() => memory
    .filter((entry) => {
      if (filter === "all") return true;
      if (filter.startsWith("scope:")) return (entry.scope || "recent") === filter.replace("scope:", "");
      return (entry.type || "event") === filter;
    })
    .filter((entry) => {
      if (!query) return true;
      return [MEMORY_TYPE_LABEL[entry.type], MEMORY_SCOPE_LABEL[entry.scope], entry.name, entry.chapter, entry.meta, entry.summary]
        .join(" ")
        .toLowerCase()
        .includes(query);
    })
    .sort((a, b) => {
      const scopeDiff = MEMORY_SCOPE_ORDER.indexOf(a.scope || "recent") - MEMORY_SCOPE_ORDER.indexOf(b.scope || "recent");
      if (scopeDiff) return scopeDiff;
      return Number(b.chapter || 0) - Number(a.chapter || 0);
    }), [filter, memory, query]);
  const filteredIds = filteredMemory.map((entry) => entry.id);
  const markedEntries = memory.filter((entry) => markedSet.has(entry.id));
  const allFilteredMarked = filteredIds.length > 0 && filteredIds.every((id) => markedSet.has(id));
  useEffect(() => {
    setMarkedIds((current) => {
      const validIds = new Set(memory.map((entry) => entry.id));
      const next = current.filter((id) => validIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [memory]);

  function snapshotMemory(list) {
    return list.map((entry) => normalizeMemoryEntry(entry));
  }

  function commitMemoryChange(nextMemory, label, detail, afterCommit) {
    const before = snapshotMemory(memory);
    const after = snapshotMemory(nextMemory);
    const nextHistory = normalizeMemoryHistory([
      {
        id: uid("memory-op"),
        label,
        detail,
        before,
        after,
        createdAt: new Date().toISOString(),
        actor: "user"
      },
      ...operationHistory
    ]);
    onChange(after, nextHistory);
    afterCommit?.();
  }

  function undoOperation(record) {
    if (record.undoneAt) return;
    const nextHistory = normalizeMemoryHistory(operationHistory.map((item) => item.id === record.id ? {
      ...item,
      undoneAt: new Date().toISOString()
    } : item));
    onChange(snapshotMemory(record.before), nextHistory);
    setMarkedIds([]);
  }

  function updateEntry(id, field, value) {
    onChange(memory.map((entry) => {
      if (entry.id !== id) return entry;
      const patch = { [field]: value, updatedAt: new Date().toISOString() };
      if (field === "selected") patch.contextMode = value ? "auto" : "off";
      if (field === "scope" && value === "archive") {
        patch.selected = false;
        patch.contextMode = "off";
      }
      if (field === "contextMode") patch.selected = value !== "off";
      return normalizeMemoryEntry({ ...entry, ...patch });
    }));
  }

  function addEntry() {
    const next = normalizeMemoryEntry({
      id: uid("memory"),
      type: "event",
      scope: "recent",
      importance: "normal",
      contextMode: "auto",
      name: "",
      chapter: "",
      meta: "",
      summary: "",
      selected: true,
      updatedAt: new Date().toISOString()
    });
    commitMemoryChange([next, ...memory], "新增记忆", "新增了一条空白记忆。", () => setMarkedIds([next.id]));
  }

  function removeEntry(id) {
    const target = memory.find((entry) => entry.id === id);
    if (!target) return;
    if (!window.confirm(`确定删除「${target.name || "未命名记忆"}」吗？可在操作记录中撤回。`)) return;
    commitMemoryChange(
      memory.filter((entry) => entry.id !== id),
      "删除记忆",
      `删除了「${target.name || "未命名记忆"}」。`,
      () => setMarkedIds((current) => current.filter((item) => item !== id))
    );
  }

  function toggleMarked(id, checked) {
    setMarkedIds((current) => {
      if (!checked) return current.filter((item) => item !== id);
      return current.includes(id) ? current : [...current, id];
    });
  }

  function markFiltered() {
    setMarkedIds((current) => compactUnique([...current, ...filteredIds]));
  }

  function clearMarked() {
    setMarkedIds([]);
  }

  function mergeIds(ids, label = "合并所选记忆", detailPrefix = "人工合并") {
    const idSet = new Set(ids);
    const entries = memory.filter((entry) => idSet.has(entry.id));
    if (entries.length < 2) return;
    if (label === "合并所选记忆" && !window.confirm(`确定把已勾选的 ${entries.length} 条记忆合并成一条吗？可在操作记录中撤回。`)) return;
    const merged = mergeMemoryEntries(entries);
    commitMemoryChange(
      [merged, ...memory.filter((entry) => !idSet.has(entry.id))],
      label,
      `${detailPrefix} ${entries.length} 条记忆为「${merged.name || "合并记忆"}」。`,
      () => {
        setMarkedIds([merged.id]);
        setAnalysisOpen(true);
      }
    );
  }

  function mergeMarked() {
    if (markedEntries.length < 2) return;
    mergeIds(markedIds);
  }

  function removeMarked() {
    if (!markedIds.length) return;
    if (!window.confirm(`确定删除已勾选的 ${markedIds.length} 条记忆吗？可在操作记录中撤回。`)) return;
    const idSet = new Set(markedIds);
    commitMemoryChange(
      memory.filter((entry) => !idSet.has(entry.id)),
      "删除所选记忆",
      `删除了 ${markedIds.length} 条记忆。`,
      () => setMarkedIds([])
    );
  }

  function organizeMemories() {
    if (analyzing || !memory.length) return;
    setAnalyzing(true);
    setAnalysisOpen(true);
    setAnalysisError("");
    try {
      const result = optimizeMemoryEntriesLikeWeb(memory);
      commitMemoryChange(
        result.memory,
        "整理记忆",
        `按 web 端规则整理：合并 ${result.merged} 条，归档 ${result.archived} 条；当前核心 ${result.core} 条、近期 ${result.recent} 条。`
      );
    } catch (error) {
      setAnalysisError(readError(error));
    } finally {
      setAnalyzing(false);
    }
  }

  function disableArchivedSelected() {
    if (!localAnalysis.archivedSelected.length) return;
    const idSet = new Set(localAnalysis.archivedSelected);
    commitMemoryChange(
      memory.map((entry) => idSet.has(entry.id) ? normalizeMemoryEntry({ ...entry, selected: false, contextMode: "off", updatedAt: new Date().toISOString() }) : entry),
      "清理归档上下文",
      `将 ${localAnalysis.archivedSelected.length} 条归档记忆移出后续上下文。`
    );
  }

  return (
    <section className="memory-editor">
      <header className="memory-header">
        <div>
          <span className="panel-kicker">本地剧情记忆</span>
          <h2>记忆库</h2>
          <p>整理记忆使用 web 端同款本地规则；合并、归档和删除会写入本机作品文件。</p>
        </div>
        <button className="primary-button" onClick={addEntry}><Plus size={17} />新增记忆</button>
      </header>

      <div className="memory-action-bar">
        <div className="memory-stat-row">
          <span>总计 <strong>{localAnalysis.total}</strong></span>
          <span>进上下文 <strong>{localAnalysis.selected}</strong></span>
          <span>本地相似组 <strong>{localAnalysis.duplicateGroups.length}</strong></span>
          <span>已勾选 <strong>{markedIds.length}</strong></span>
        </div>
        <div className="memory-batch-actions">
          <button className="icon-label-button compact" onClick={organizeMemories} disabled={analyzing || !memory.length}>{analyzing ? <LoaderCircle className="spin" size={15} /> : <Brain size={15} />}{analyzing ? "整理中" : "整理记忆"}</button>
          <button className="icon-label-button compact" onClick={allFilteredMarked ? clearMarked : markFiltered} disabled={!filteredIds.length}><Check size={15} />{allFilteredMarked ? "取消选择" : "选择当前"}</button>
          <button className="icon-label-button compact" onClick={mergeMarked} disabled={markedEntries.length < 2}><Tags size={15} />人工合并所选</button>
          <button className="icon-label-button compact destructive" onClick={removeMarked} disabled={!markedIds.length}><Trash2 size={15} />删除所选</button>
        </div>
      </div>

      {operationHistory.length ? (
        <section className="memory-operation-log">
          <div><span className="panel-kicker">操作记录</span><strong>最近 {operationHistory.length} 次敏感操作，{activeOperationCount} 次可撤回</strong></div>
          <div className="memory-operation-list">
            {operationHistory.map((record) => (
              <article key={record.id}>
                <div><strong>{record.label}{record.undoneAt ? "（已撤回）" : ""}</strong><span>{record.detail}</span></div>
                <button className="text-button" onClick={() => undoOperation(record)} disabled={Boolean(record.undoneAt)}><RotateCcw size={14} />撤回</button>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {(analysisOpen || analysisError) ? (
        <section className="memory-analysis-panel">
          <div className="memory-analysis-grid">
            <div><span>空名称</span><strong>{localAnalysis.missingName.length}</strong></div>
            <div><span>空摘要</span><strong>{localAnalysis.missingSummary.length}</strong></div>
            <div><span>归档仍选中</span><strong>{localAnalysis.archivedSelected.length}</strong></div>
            <div><span>核心记忆</span><strong>{localAnalysis.scopeCounts.core || 0}</strong></div>
          </div>
          <div className="memory-analysis-actions">
            <button className="icon-label-button compact" onClick={organizeMemories} disabled={analyzing || !memory.length}>{analyzing ? <LoaderCircle className="spin" size={15} /> : <WandSparkles size={15} />}{analyzing ? "整理中" : "重新整理"}</button>
            <button className="icon-label-button compact" onClick={disableArchivedSelected} disabled={!localAnalysis.archivedSelected.length}><Check size={15} />归档不进上下文</button>
          </div>
          {analysisError ? <div className="form-error">整理失败：{analysisError}</div> : null}
          {localAnalysis.duplicateGroups.length ? (
            <div className="memory-suggestion-group">
              <h3>本地相似组</h3>
              {localAnalysis.duplicateGroups.map((group) => (
                <article className="memory-suggestion-card compact-card" key={group.ids.join("-")}>
                  <div>
                    <strong>{group.name}</strong>
                    <p>{group.count} 条相似记忆{group.chapters ? `，涉及第 ${group.chapters} 章` : ""}。可以先选中后人工合并，或直接点击整理记忆按 web 端规则自动处理。</p>
                  </div>
                  <button className="text-button" onClick={() => setMarkedIds(group.ids)}>选中相关</button>
                </article>
              ))}
            </div>
          ) : (
            <p className="memory-analysis-empty">点击“整理记忆”后，会按 web 端规则在本机合并重复记忆、归档旧情节，并保留操作记录用于撤回。</p>
          )}
        </section>
      ) : null}

      <div className="memory-toolbar">
        <label className="memory-search"><span><Search size={14} />搜索记忆</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索角色、道具、状态或摘要" /></label>
        <div className="memory-filter-buttons">
          {[
            ["all", "全部"],
            ...MEMORY_SCOPE_ORDER.map((scope) => [`scope:${scope}`, MEMORY_SCOPE_LABEL[scope]]),
            ...MEMORY_TYPE_ORDER.map((type) => [type, MEMORY_TYPE_LABEL[type]])
          ].map(([value, label]) => <button className={filter === value ? "active" : ""} key={value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
      </div>
      {filteredMemory.length ? <div className="memory-list">
        {filteredMemory.map((entry, index) => (
          <article className={`memory-entry ${entry.selected !== false ? "selected" : ""} ${markedSet.has(entry.id) ? "marked" : ""}`} key={entry.id}>
            <div className="memory-entry-head">
              <label className="memory-batch-check">
                <input type="checkbox" checked={markedSet.has(entry.id)} onChange={(event) => toggleMarked(entry.id, event.target.checked)} />
                <span>{MEMORY_TYPE_LABEL[entry.type] || "记忆"} {index + 1}</span>
              </label>
              <button className="icon-button destructive" onClick={() => removeEntry(entry.id)} title="删除记忆"><Trash2 size={16} /></button>
            </div>
            <div className="memory-meta-grid">
              <label><span>类型</span><select value={entry.type || "event"} onChange={(event) => updateEntry(entry.id, "type", event.target.value)}>{MEMORY_TYPE_ORDER.map((type) => <option value={type} key={type}>{MEMORY_TYPE_LABEL[type]}</option>)}</select></label>
              <label><span>范围</span><select value={entry.scope || "recent"} onChange={(event) => updateEntry(entry.id, "scope", event.target.value)}>{MEMORY_SCOPE_ORDER.map((scope) => <option value={scope} key={scope}>{MEMORY_SCOPE_LABEL[scope]}</option>)}</select></label>
              <label><span>重要性</span><select value={entry.importance || "normal"} onChange={(event) => updateEntry(entry.id, "importance", event.target.value)}>{MEMORY_IMPORTANCE_ORDER.map((importance) => <option value={importance} key={importance}>{MEMORY_IMPORTANCE_LABEL[importance]}</option>)}</select></label>
              <label><span>来源章节</span><input value={entry.chapter || ""} onChange={(event) => updateEntry(entry.id, "chapter", event.target.value)} placeholder="例如：第 12 章" /></label>
            </div>
            <label><span>名称</span><input value={entry.name || ""} onChange={(event) => updateEntry(entry.id, "name", event.target.value)} placeholder="例如：张大海与老宅地契" /></label>
            <label><span>身份 / 状态 / 归属</span><input value={entry.meta || ""} onChange={(event) => updateEntry(entry.id, "meta", event.target.value)} placeholder="例如：主角持有 / 未解决 / 已归档" /></label>
            <label><span>阶段</span><input value={entry.stage || ""} onChange={(event) => updateEntry(entry.id, "stage", event.target.value)} placeholder="例如：第一卷 / 边城篇" /></label>
            <label><span>可复用摘要</span><textarea value={entry.summary || ""} onChange={(event) => updateEntry(entry.id, "summary", event.target.value)} placeholder="写清楚已经发生了什么，以及后续必须遵守的约束。" /></label>
            <label className="checkbox-field memory-selected"><input type="checkbox" checked={entry.selected !== false} onChange={(event) => updateEntry(entry.id, "selected", event.target.checked)} /><span>后续生成时纳入上下文</span></label>
          </article>
        ))}
      </div> : <section className="memory-empty"><Brain size={30} /><h2>没有匹配的剧情记忆</h2><p>换个筛选条件，或新增一条人物、事件、道具和伏笔记忆。</p><button className="primary-button" onClick={addEntry}><Plus size={17} />新增记忆</button></section>}
    </section>
  );
}

function NewProjectDialog({ userId, onEnsureGenerationEntitlement, onClose, onCreated }) {
  const [draft, setDraft] = useState(() => ({
    title: "",
    genre: "",
    style: "",
    ...DEFAULT_VOLUME_PRESET,
    premise: "",
    seedContent: "",
    outline: normalizeOutline(),
    chapters: [],
    memory: [],
    memoryCandidates: [],
    memoryHistory: [],
    skills: DEFAULT_SKILLS.map((skill) => ({ ...skill })),
    chatMessages: []
  }));
  const [submitting, setSubmitting] = useState(false);
  const [inferring, setInferring] = useState(false);
  const [error, setError] = useState("");

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError("");
  }

  function updateOutline(field, value) {
    setDraft((current) => ({ ...current, outline: { ...current.outline, [field]: value } }));
    setError("");
  }

  function updateMemoryCandidate(id, patch) {
    setDraft((current) => ({
      ...current,
      memoryCandidates: (current.memoryCandidates || []).map((entry) => entry.id === id ? normalizeMemoryEntry({ ...entry, ...patch }) : entry)
    }));
    setError("");
  }

  function normalizeImport(raw) {
    const source = raw?.project && typeof raw.project === "object" ? raw.project : raw;
    if (!source || typeof source !== "object" || Array.isArray(source)) throw new Error("JSON 根节点必须是对象。");
    return {
      ...draft,
      title: String(source.title || source.name || source["小说名"] || "").trim(),
      genre: Array.isArray(source.genre) ? source.genre.join(" / ") : String(source.genre || source["题材"] || "").trim(),
      style: Array.isArray(source.style) ? source.style.join(" / ") : String(source.style || source["风格"] || "").trim(),
      volumeCount: String(source.volumeCount || source["卷数"] || DEFAULT_VOLUME_PRESET.volumeCount),
      chaptersPerVolume: String(source.chaptersPerVolume || source["每卷章数"] || DEFAULT_VOLUME_PRESET.chaptersPerVolume),
      targetWords: String(source.targetWords || source["每章字数"] || DEFAULT_VOLUME_PRESET.targetWords),
      premise: String(source.premise || source["核心设定"] || "").trim(),
      seedContent: String(source.seedContent || source.presetContent || source["预设内容"] || source["样章"] || "").trim(),
      outline: normalizeOutline(source.outline || source["大纲"] || {}),
      chapters: Array.isArray(source.chapters || source["章节"]) ? (source.chapters || source["章节"]) : [],
      memory: Array.isArray(source.memory || source["记忆"]) ? (source.memory || source["记忆"]) : [],
      memoryCandidates: normalizeCoreMemoryCandidates(source.coreMemoryCandidates || source.core_memory_candidates || []),
      memoryHistory: Array.isArray(source.memoryHistory || source.memory_history) ? (source.memoryHistory || source.memory_history) : [],
      skills: Array.isArray(source.skills) && source.skills.length ? source.skills : DEFAULT_SKILLS.map((skill) => ({ ...skill })),
      chatMessages: Array.isArray(source.chatMessages) ? source.chatMessages : []
    };
  }

  async function importJson(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setDraft(normalizeImport(JSON.parse(await file.text())));
      setError("");
    } catch (importError) {
      setError(`JSON 导入失败：${readError(importError)}`);
    }
  }

  async function downloadTemplate() {
    try {
      await downloadTextFile("文灵AI新建小说模板.json", JSON.stringify(NEW_PROJECT_TEMPLATE, null, 2));
    } catch (templateError) {
      setError(`模板保存失败：${readError(templateError)}`);
    }
  }

  async function inferOutline() {
    if (inferring) return;
    if (!draft.title.trim() || !draft.premise.trim()) {
      setError("请先填写小说名称和核心设定，再推理大纲。");
      return;
    }
    setInferring(true);
    setError("");
    try {
      onEnsureGenerationEntitlement();
      let streamedText = "";
      const result = await generateLocalTextStream(userId, {
        prompt: [
          "请根据下面的新书资料推理一版长篇小说大纲。",
          "只返回 JSON，不要 Markdown，不要解释。",
          "JSON 字段必须包含 synopsis, mainArc, actPlan, chapterPlan, foreshadowPlan, coreMemoryCandidates。",
          "所有内容和嵌套对象字段必须使用中文；伏笔条目使用“铺垫”“回收”“埋设章节”，不要输出 placement、setup、payoff 等英文键。",
          "coreMemoryCandidates 用于新书初始化记忆库，最多 10 条，只放长期必须继承的事实：主角身份、关键关系、重要道具、世界规则、长期伤势、主线伏笔。",
          "coreMemoryCandidates 每条包含 type, name, meta, summary, importance；type 只能是 character、ally、item、event、location；importance 只能是 critical 或 normal。",
          `小说名：${draft.title}`,
          `题材：${draft.genre}`,
          `风格：${draft.style}`,
          `卷数：${draft.volumeCount}`,
          `每卷章数：${draft.chaptersPerVolume}`,
          `每章目标字数：${draft.targetWords}`,
          `核心设定：${draft.premise}`,
          `预设内容：${draft.seedContent}`
        ].join("\n")
      }, (delta) => {
        streamedText += delta;
      });
      const parsed = parseJsonFromAiText(result.text || streamedText);
      setDraft((current) => ({
        ...current,
        outline: normalizeOutline(parsed),
        memoryCandidates: normalizeCoreMemoryCandidates(parsed.coreMemoryCandidates || parsed.core_memory_candidates || [])
      }));
    } catch (inferError) {
      setError(`AI 推理大纲失败：${readError(inferError)}。也可以先手动填写大纲后创建。`);
    } finally {
      setInferring(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!draft.title.trim()) {
      setError("请先填写小说名称。");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const selectedMemoryCandidates = (draft.memoryCandidates || []).filter((entry) => entry.selected !== false);
      await onCreated({
        ...draft,
        title: draft.title.trim(),
        genre: draft.genre.trim(),
        style: draft.style.trim(),
        premise: draft.premise.trim(),
        seedContent: draft.seedContent.trim(),
        outline: normalizeOutline(draft.outline),
        chapters: draft.chapters.length ? draft.chapters : [{ number: 1, title: "第一章", goal: "", summary: "", content: "" }],
        memory: [...draft.memory, ...selectedMemoryCandidates].map(normalizeMemoryEntry),
        memoryHistory: normalizeMemoryHistory(draft.memoryHistory),
        skills: draft.skills,
        chatMessages: draft.chatMessages
      });
    } catch (submitError) {
      setError(readError(submitError));
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="project-dialog new-project-dialog" role="dialog" aria-modal="true" aria-labelledby="new-project-title">
        <div className="dialog-header">
          <div><span className="panel-kicker">新书初始化</span><h2 id="new-project-title">创建一部小说</h2></div>
          <button className="icon-button" onClick={onClose} title="关闭">×</button>
        </div>
        <form onSubmit={submit} className="project-form">
          <div className="new-project-import">
            <div><strong>JSON 导入 / 备份恢复</strong><span>可上传 web 端或客户端导出的完整备份，也可以下载模板后填写资料。</span></div>
            <div className="toolbar"><button type="button" className="icon-label-button compact" onClick={downloadTemplate}><Download size={15} />下载模板</button><label className="file-upload-button"><Import size={15} />上传 JSON<input type="file" accept=".json,application/json" onChange={importJson} hidden /></label></div>
          </div>
          <label><span>小说名称</span><input autoFocus value={draft.title} onChange={(event) => update("title", event.target.value)} placeholder="例如：北坡有饭香" disabled={submitting} /></label>
          <div className="field-row">
            <TagInput label="题材" value={draft.genre} options={GENRE_OPTIONS} onChange={(value) => update("genre", value)} disabled={submitting} />
            <TagInput label="风格" value={draft.style} options={STYLE_OPTIONS} onChange={(value) => update("style", value)} disabled={submitting} />
          </div>
          <div className="field-row three">
            <label><span>准备生成多少卷</span><input type="number" min="1" max="20" value={draft.volumeCount} onChange={(event) => update("volumeCount", event.target.value)} disabled={submitting} /></label>
            <label><span>每卷多少章</span><input type="number" min="1" max="200" value={draft.chaptersPerVolume} onChange={(event) => update("chaptersPerVolume", event.target.value)} disabled={submitting} /></label>
            <label><span>每章目标字数</span><input type="number" min="500" step="100" value={draft.targetWords} onChange={(event) => update("targetWords", event.target.value)} disabled={submitting} /></label>
          </div>
          <label><span>核心设定</span><textarea value={draft.premise} onChange={(event) => update("premise", event.target.value)} placeholder="主角是谁，核心冲突是什么，世界或规则有什么特别之处。" disabled={submitting} /></label>
          <label><span>预设内容</span><textarea value={draft.seedContent} onChange={(event) => update("seedContent", event.target.value)} placeholder="可以粘贴已手写章节、样章、人物设定、世界观规则或文风样例。" disabled={submitting} /></label>
          <div className="new-project-outline-head"><h3>大纲</h3><button type="button" className="icon-label-button compact" onClick={inferOutline} disabled={submitting || inferring}>{inferring ? <LoaderCircle className="spin" size={15} /> : <WandSparkles size={15} />}{inferring ? "推理中" : "AI 推理大纲"}</button></div>
          <div className="new-project-outline-grid">
            {OUTLINE_FIELDS.map(([key, label, placeholder]) => <label key={key}><span>{label}</span><textarea value={draft.outline[key] || ""} onChange={(event) => updateOutline(key, event.target.value)} placeholder={placeholder} disabled={submitting} /></label>)}
          </div>
          {draft.memoryCandidates?.length ? (
            <section className="new-project-memory-candidates">
              <div><span className="panel-kicker">核心记忆候选</span><h3>随新书创建的长期记忆</h3></div>
              <div className="new-project-memory-list">
                {draft.memoryCandidates.map((entry) => (
                  <article key={entry.id}>
                    <label className="checkbox-field">
                      <input type="checkbox" checked={entry.selected !== false} onChange={(event) => updateMemoryCandidate(entry.id, { selected: event.target.checked, contextMode: event.target.checked ? "auto" : "off" })} disabled={submitting} />
                      <span>{entry.name || "未命名记忆"}</span>
                    </label>
                    <small>{MEMORY_TYPE_LABEL[entry.type] || "记忆"} · {entry.meta || "新书核心设定"} · {MEMORY_IMPORTANCE_LABEL[entry.importance] || "关键"}</small>
                    <p>{entry.summary}</p>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
          {(draft.chapters.length || draft.memory.length) ? <div className="settings-success"><Check size={16} />已导入 {draft.chapters.length} 个章节、{draft.memory.length} 条记忆。</div> : null}
          {error ? <div className="form-error">{error}</div> : null}
          <div className="dialog-actions"><button type="button" className="icon-label-button" onClick={onClose} disabled={submitting}>取消</button><button className="primary-button" type="submit" disabled={submitting}>{submitting ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}创建并保存到本机</button></div>
        </form>
      </section>
    </div>
  );
}

function TagInput({ label, value, options, onChange, disabled }) {
  const [draft, setDraft] = useState("");
  const selected = String(value || "").split(/\s+\/\s+/).map((item) => item.trim()).filter(Boolean);
  const filtered = options.filter((option) => !selected.includes(option) && option.includes(draft.trim())).slice(0, 8);

  function commit(next) {
    const clean = String(next || "").trim();
    if (!clean || selected.includes(clean)) return;
    onChange([...selected, clean].join(" / "));
    setDraft("");
  }

  function remove(target) {
    onChange(selected.filter((item) => item !== target).join(" / "));
  }

  return (
    <label className="tag-input"><span>{label}</span>
      <div className="tag-input-box">
        {selected.map((item) => <button type="button" key={item} onClick={() => remove(item)} disabled={disabled}>{item} ×</button>)}
        <input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commit(draft); } }} placeholder={`选择或输入${label}`} disabled={disabled} />
      </div>
      {filtered.length ? <div className="tag-options">{filtered.map((option) => <button type="button" key={option} onClick={() => commit(option)} disabled={disabled}>{option}</button>)}</div> : null}
    </label>
  );
}
