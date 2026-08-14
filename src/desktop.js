import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";

export const isDesktop = () => Boolean(window.__TAURI_INTERNALS__);

function requireDesktop() {
  if (!isDesktop()) {
    throw new Error("请通过文灵 AI 客户端启动此功能。");
  }
}

export async function loadWorkspace(userId) {
  requireDesktop();
  return invoke("load_workspace", { userId });
}

export async function loadGenerationJobs(userId) {
  requireDesktop();
  return invoke("load_generation_jobs", { userId });
}

export async function saveGenerationJobs(userId, jobs) {
  requireDesktop();
  return invoke("save_generation_jobs", { userId, input: { jobs } });
}

export async function chooseWorkspace() {
  requireDesktop();
  const path = await open({
    directory: true,
    multiple: false,
    title: "选择文灵 AI 作品目录"
  });
  return !path || Array.isArray(path) ? null : path;
}

export async function setWorkspace(path, userId, copyExisting = false) {
  requireDesktop();
  return invoke("set_workspace", { path, userId, copyExisting });
}

export async function createProject(input, userId) {
  requireDesktop();
  return invoke("create_project", { input, userId });
}

export async function importProject(userId) {
  requireDesktop();
  const path = await open({
    directory: false,
    multiple: false,
    filters: [{ name: "文灵小说备份", extensions: ["json"] }],
    title: "导入文灵小说完整备份"
  });
  if (!path || Array.isArray(path)) return null;
  return invoke("import_project_backup", { path, userId });
}

export async function saveTextFile(filename, contents, extension) {
  requireDesktop();
  const normalizedExtension = extension === "md" ? "md" : "json";
  const path = await save({
    defaultPath: filename,
    filters: [{ name: normalizedExtension === "json" ? "JSON 文件" : "Markdown 文件", extensions: [normalizedExtension] }],
    title: "保存文灵 AI 文件"
  });
  if (!path) return false;
  await invoke("save_local_text_file", { path, contents, extension: normalizedExtension });
  return true;
}

export async function deleteProject(projectId, userId) {
  requireDesktop();
  return invoke("delete_project", { projectId, userId });
}

export async function loadProject(projectId, userId) {
  requireDesktop();
  return invoke("load_project", { projectId, userId });
}

export async function saveProjectDetails(projectId, userId, input) {
  requireDesktop();
  return invoke("save_project_details", { projectId, userId, input });
}

export async function saveChapter(projectId, userId, input) {
  requireDesktop();
  return invoke("save_chapter", { projectId, userId, input });
}

export async function addChapter(projectId, userId, title = "") {
  requireDesktop();
  return invoke("add_chapter", { projectId, userId, title });
}

export async function deleteChapter(projectId, userId, chapterId) {
  requireDesktop();
  return invoke("delete_chapter", { projectId, userId, chapterId });
}

export async function getApiSettings(userId) {
  requireDesktop();
  return invoke("get_api_settings", { userId });
}

export async function saveApiSettings(userId, input) {
  requireDesktop();
  return invoke("save_api_settings", { userId, input });
}

export async function revealApiKey(userId) {
  requireDesktop();
  return invoke("reveal_api_key", { userId });
}

export async function testApiConnection(input) {
  requireDesktop();
  return invoke("test_api_connection", { input });
}

export async function generateLocalText(userId, input) {
  requireDesktop();
  return invoke("generate_local_text", { userId, input });
}

export async function generateLocalTextStream(userId, input, onDelta) {
  requireDesktop();
  const requestId = `stream-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const unlisten = await listen("local-generation-stream", (event) => {
    const payload = event.payload || {};
    if (payload.requestId !== requestId) return;
    if (payload.delta && typeof onDelta === "function") onDelta(String(payload.delta), payload);
  });
  try {
    return await invoke("generate_local_text_stream", { userId, input, requestId });
  } finally {
    unlisten();
  }
}
