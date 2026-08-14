use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::error::Error;
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use uuid::Uuid;

const WORKSPACE_KEY: &str = "workspace_path";
const MODEL_REQUEST_TIMEOUT_SECONDS: u64 = 240;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LocalProject {
    id: String,
    title: String,
    genre: String,
    style: String,
    path: String,
    chapter_count: i64,
    word_count: i64,
    memory_count: i64,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct WorkspacePayload {
    workspace_path: String,
    is_configured: bool,
    projects: Vec<LocalProject>,
    migrated_project_count: usize,
}

#[derive(Debug)]
struct ProjectMigration {
    id: String,
    source: PathBuf,
    target: PathBuf,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProjectInput {
    title: String,
    #[serde(default)]
    genre: String,
    #[serde(default)]
    style: String,
    #[serde(default)]
    premise: String,
    #[serde(default)]
    seed_content: String,
    #[serde(default)]
    volume_count: String,
    #[serde(default)]
    chapters_per_volume: String,
    #[serde(default)]
    target_words: String,
    #[serde(default)]
    outline: Value,
    #[serde(default)]
    memory: Value,
    #[serde(default)]
    memory_history: Value,
    #[serde(default)]
    chapters: Vec<Value>,
    #[serde(default)]
    skills: Value,
    #[serde(default)]
    chat_messages: Value,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ChapterDocument {
    id: String,
    number: i64,
    title: String,
    goal: String,
    summary: String,
    content: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProjectDocument {
    id: String,
    title: String,
    genre: String,
    style: String,
    premise: String,
    seed_content: String,
    volume_count: String,
    chapters_per_volume: String,
    target_words: String,
    outline: Value,
    memory: Value,
    memory_history: Value,
    skills: Value,
    chat_messages: Value,
    chapters: Vec<ChapterDocument>,
    updated_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProjectDetailsInput {
    title: String,
    #[serde(default)]
    genre: String,
    #[serde(default)]
    style: String,
    #[serde(default)]
    premise: String,
    #[serde(default)]
    seed_content: String,
    #[serde(default)]
    volume_count: String,
    #[serde(default)]
    chapters_per_volume: String,
    #[serde(default)]
    target_words: String,
    #[serde(default)]
    outline: Value,
    #[serde(default)]
    memory: Value,
    #[serde(default)]
    memory_history: Value,
    #[serde(default)]
    skills: Value,
    #[serde(default)]
    chat_messages: Value,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChapterInput {
    id: String,
    number: i64,
    #[serde(default)]
    title: String,
    #[serde(default)]
    goal: String,
    #[serde(default)]
    summary: String,
    #[serde(default)]
    content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LocalApiSettings {
    #[serde(default = "default_provider")]
    provider: String,
    #[serde(default)]
    base_url: String,
    #[serde(default)]
    endpoint: String,
    #[serde(default)]
    model: String,
    #[serde(default = "default_temperature")]
    temperature: String,
    #[serde(default = "default_max_tokens")]
    max_tokens: String,
    #[serde(default)]
    api_key_configured: bool,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    api_key: String,
    #[serde(default)]
    updated_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ClientSettingsFile {
    schema: String,
    #[serde(default)]
    api_by_user: BTreeMap<String, LocalApiSettings>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LocalApiSettingsInput {
    #[serde(default)]
    provider: String,
    #[serde(default)]
    base_url: String,
    #[serde(default)]
    model: String,
    #[serde(default)]
    temperature: String,
    #[serde(default)]
    max_tokens: String,
    #[serde(default)]
    api_key: String,
    #[serde(default)]
    clear_api_key: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ApiConnectionTestInput {
    #[serde(default)]
    user_id: String,
    #[serde(default)]
    base_url: String,
    #[serde(default)]
    endpoint: String,
    #[serde(default)]
    model: String,
    #[serde(default)]
    api_key: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ApiConnectionTestResult {
    message: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ApiKeyRevealResult {
    api_key: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LocalGenerationInput {
    prompt: String,
    #[serde(default)]
    temperature: Option<f64>,
    #[serde(default)]
    max_tokens: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct LocalGenerationResult {
    text: String,
    model: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GenerationJobsInput {
    jobs: Value,
}

fn io_error(error: impl ToString) -> String {
    error.to_string()
}

fn now_iso() -> String {
    Utc::now().to_rfc3339()
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let directory = app.path().app_local_data_dir().map_err(io_error)?;
    fs::create_dir_all(&directory).map_err(io_error)?;
    Ok(directory)
}

fn database_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("wenling-local.sqlite"))
}

fn open_database(app: &AppHandle) -> Result<Connection, String> {
    let connection = Connection::open(database_path(app)?).map_err(io_error)?;
    connection
        .execute_batch(
            "
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        genre TEXT NOT NULL DEFAULT '',
        style TEXT NOT NULL DEFAULT '',
        path TEXT NOT NULL UNIQUE,
        chapter_count INTEGER NOT NULL DEFAULT 0,
        word_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_api_settings (
        user_id TEXT PRIMARY KEY,
        provider TEXT NOT NULL DEFAULT 'openai-compatible',
        base_url TEXT NOT NULL DEFAULT '',
        endpoint TEXT NOT NULL DEFAULT '',
        model TEXT NOT NULL DEFAULT '',
        temperature TEXT NOT NULL DEFAULT '0.78',
        max_tokens TEXT NOT NULL DEFAULT '1800',
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_projects_user_updated_at ON projects(user_id, updated_at DESC);
      ",
        )
        .map_err(io_error)?;
    Ok(connection)
}

fn get_setting(connection: &Connection, key: &str) -> Result<Option<String>, String> {
    connection
        .query_row(
            "SELECT value FROM app_settings WHERE key = ?",
            [key],
            |row| row.get(0),
        )
        .optional()
        .map_err(io_error)
}

fn set_setting(connection: &Connection, key: &str, value: &str) -> Result<(), String> {
    connection
        .execute(
            "
      INSERT INTO app_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      ",
            params![key, value, now_iso()],
        )
        .map_err(io_error)?;
    Ok(())
}

fn workspace_key(user_id: &str) -> String {
    format!("{}:{}", WORKSPACE_KEY, user_id.trim())
}

fn ensure_workspace(path: &Path) -> Result<PathBuf, String> {
    if path.as_os_str().is_empty() {
        return Err("作品目录不能为空。".into());
    }
    fs::create_dir_all(path).map_err(io_error)?;
    fs::canonicalize(path).map_err(io_error)
}

fn configured_workspace_root(
    _app: &AppHandle,
    connection: &Connection,
    user_id: &str,
) -> Result<Option<PathBuf>, String> {
    let user_id = user_id.trim();
    if user_id.is_empty() {
        return Err("本地用户标识不能为空。".into());
    }
    let key = workspace_key(user_id);
    let Some(value) = get_setting(connection, &key)? else {
        return Ok(None);
    };
    if value.trim().is_empty() {
        return Ok(None);
    }
    let root = ensure_workspace(Path::new(value.trim()))?;
    Ok(Some(root))
}

fn workspace_root(
    app: &AppHandle,
    connection: &Connection,
    user_id: &str,
) -> Result<PathBuf, String> {
    configured_workspace_root(app, connection, user_id)?
        .ok_or_else(|| "请先选择作品目录。".to_string())
}

fn local_project_memory_count(project_path: &str) -> i64 {
    let path = PathBuf::from(project_path).join("memory.json");
    let Ok(content) = fs::read_to_string(path) else {
        return 0;
    };
    serde_json::from_str::<Value>(&content)
        .ok()
        .and_then(|value| value.as_array().map(|items| items.len() as i64))
        .unwrap_or(0)
}

fn generation_jobs_path(
    app: &AppHandle,
    connection: &Connection,
    user_id: &str,
) -> Result<PathBuf, String> {
    Ok(workspace_root(app, connection, user_id)?.join("generation-jobs.json"))
}

fn list_projects(connection: &Connection, user_id: &str) -> Result<Vec<LocalProject>, String> {
    let mut statement = connection
        .prepare(
            "
      SELECT id, title, genre, style, path, chapter_count, word_count, created_at, updated_at
      FROM projects
      WHERE user_id = ?
      ORDER BY updated_at DESC, created_at DESC
      ",
        )
        .map_err(io_error)?;
    let rows = statement
        .query_map([user_id], |row| {
            let path: String = row.get(4)?;
            Ok(LocalProject {
                id: row.get(0)?,
                title: row.get(1)?,
                genre: row.get(2)?,
                style: row.get(3)?,
                memory_count: local_project_memory_count(&path),
                path,
                chapter_count: row.get(5)?,
                word_count: row.get(6)?,
                created_at: row.get(7)?,
                updated_at: row.get(8)?,
            })
        })
        .map_err(io_error)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(io_error)
}

fn copy_directory_recursive(source: &Path, target: &Path) -> Result<(), String> {
    fs::create_dir_all(target).map_err(io_error)?;
    for entry in fs::read_dir(source).map_err(io_error)? {
        let entry = entry.map_err(io_error)?;
        let file_type = entry.file_type().map_err(io_error)?;
        let target_path = target.join(entry.file_name());
        if file_type.is_symlink() {
            return Err(format!("作品目录包含不支持迁移的链接文件：{}", entry.path().display()));
        }
        if file_type.is_dir() {
            copy_directory_recursive(&entry.path(), &target_path)?;
        } else if file_type.is_file() {
            fs::copy(entry.path(), target_path).map_err(io_error)?;
        }
    }
    Ok(())
}

fn copy_project_directory(source: &Path, target: &Path) -> Result<(), String> {
    let parent = target.parent().ok_or("目标作品目录无效。")?;
    let name = target
        .file_name()
        .ok_or("目标作品目录无效。")?
        .to_string_lossy();
    let staging = parent.join(format!(".{}.wenling-migrating-{}", name, Uuid::new_v4()));
    if let Err(error) = copy_directory_recursive(source, &staging) {
        let _ = fs::remove_dir_all(&staging);
        return Err(error);
    }
    if let Err(error) = fs::rename(&staging, target) {
        let _ = fs::remove_dir_all(&staging);
        return Err(io_error(error));
    }
    Ok(())
}

fn cleanup_migration_targets(paths: &[PathBuf]) {
    for path in paths.iter().rev() {
        let _ = fs::remove_dir_all(path);
    }
}

fn copy_generation_jobs(source_root: &Path, target_root: &Path) -> Result<(), String> {
    let source = source_root.join("generation-jobs.json");
    let target = target_root.join("generation-jobs.json");
    if source.is_file() && !target.exists() {
        fs::copy(source, target).map_err(io_error)?;
    }
    Ok(())
}

fn migrate_existing_projects(
    connection: &mut Connection,
    user_id: &str,
    target_root: &Path,
) -> Result<usize, String> {
    let target_root = fs::canonicalize(target_root).map_err(io_error)?;
    let mut migrations = Vec::new();

    for project in list_projects(connection, user_id)? {
        let source = PathBuf::from(&project.path);
        if !source.exists() {
            return Err(format!("无法迁移《{}》：原作品目录不存在。", project.title));
        }
        let source = fs::canonicalize(&source).map_err(io_error)?;
        if !source.is_dir() {
            return Err(format!("无法迁移《{}》：原作品路径不是目录。", project.title));
        }
        if source.starts_with(&target_root) {
            continue;
        }
        if target_root.starts_with(&source) {
            return Err(format!("目标目录不能位于《{}》的作品目录内。", project.title));
        }
        let folder_name = source.file_name().ok_or("作品目录无效。")?;
        let target = target_root.join(folder_name);
        if target.exists() {
            return Err(format!("无法迁移《{}》：目标目录已存在同名作品。", project.title));
        }
        migrations.push(ProjectMigration {
            id: project.id,
            source,
            target,
        });
    }

    let mut copied_targets = Vec::new();
    for migration in &migrations {
        if let Err(error) = copy_project_directory(&migration.source, &migration.target) {
            cleanup_migration_targets(&copied_targets);
            return Err(error);
        }
        copied_targets.push(migration.target.clone());
    }

    let transaction = connection.transaction().map_err(io_error)?;
    let update_result: Result<(), String> = (|| {
        for migration in &migrations {
            transaction
                .execute(
                    "UPDATE projects SET path = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                    params![
                        migration.target.to_string_lossy(),
                        now_iso(),
                        migration.id,
                        user_id
                    ],
                )
                .map_err(io_error)?;
        }
        Ok(())
    })();
    if let Err(error) = update_result {
        drop(transaction);
        cleanup_migration_targets(&copied_targets);
        return Err(error);
    }
    if let Err(error) = transaction.commit() {
        cleanup_migration_targets(&copied_targets);
        return Err(io_error(error));
    }
    Ok(migrations.len())
}

#[cfg(test)]
mod workspace_migration_tests {
    use super::*;

    #[test]
    fn migration_copies_project_and_updates_its_local_path() {
        let sandbox = std::env::temp_dir().join(format!("wenling-migration-{}", Uuid::new_v4()));
        let source_root = sandbox.join("source");
        let target_root = sandbox.join("target");
        let project_root = source_root.join("北坡有饭香-12345678");
        fs::create_dir_all(project_root.join("chapters")).unwrap();
        fs::create_dir_all(&target_root).unwrap();
        fs::write(project_root.join("project.json"), "{}").unwrap();
        fs::write(project_root.join("chapters").join("001-第一章.md"), "正文").unwrap();

        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "
                CREATE TABLE projects (
                  id TEXT PRIMARY KEY,
                  user_id TEXT NOT NULL,
                  title TEXT NOT NULL,
                  genre TEXT NOT NULL,
                  style TEXT NOT NULL,
                  path TEXT NOT NULL,
                  chapter_count INTEGER NOT NULL,
                  word_count INTEGER NOT NULL,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );
                ",
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO projects (id, user_id, title, genre, style, path, chapter_count, word_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                params![
                    "project-1",
                    "user-1",
                    "北坡有饭香",
                    "现实",
                    "生活",
                    project_root.to_string_lossy(),
                    1_i64,
                    2_i64,
                    now_iso(),
                    now_iso()
                ],
            )
            .unwrap();

        assert_eq!(migrate_existing_projects(&mut connection, "user-1", &target_root).unwrap(), 1);
        let copied_root = target_root.join("北坡有饭香-12345678");
        assert!(copied_root.join("project.json").is_file());
        assert!(copied_root.join("chapters").join("001-第一章.md").is_file());
        assert!(project_root.exists());

        let stored_path: String = connection
            .query_row("SELECT path FROM projects WHERE id = 'project-1'", [], |row| row.get(0))
            .unwrap();
        assert_eq!(PathBuf::from(stored_path), fs::canonicalize(copied_root).unwrap());
        let _ = fs::remove_dir_all(sandbox);
    }
}

fn project_from_row(
    connection: &Connection,
    id: &str,
    user_id: &str,
) -> Result<LocalProject, String> {
    connection
        .query_row(
            "
      SELECT id, title, genre, style, path, chapter_count, word_count, created_at, updated_at
      FROM projects WHERE id = ? AND user_id = ?
      ",
            [id, user_id],
            |row| {
                let path: String = row.get(4)?;
                Ok(LocalProject {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    genre: row.get(2)?,
                    style: row.get(3)?,
                    memory_count: local_project_memory_count(&path),
                    path,
                    chapter_count: row.get(5)?,
                    word_count: row.get(6)?,
                    created_at: row.get(7)?,
                    updated_at: row.get(8)?,
                })
            },
        )
        .map_err(io_error)
}

fn sanitize_folder_name(value: &str) -> String {
    let blocked = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
    let cleaned: String = value
        .trim()
        .chars()
        .map(|character| {
            if character.is_control() || blocked.contains(&character) {
                '_'
            } else {
                character
            }
        })
        .collect();
    let cleaned = cleaned.trim_matches(&['.', ' '][..]).trim();
    if cleaned.is_empty() {
        "未命名小说".into()
    } else {
        cleaned.chars().take(72).collect()
    }
}

fn write_new_json(path: &Path, value: &Value) -> Result<(), String> {
    let serialized = serde_json::to_string_pretty(value).map_err(io_error)?;
    fs::write(path, serialized).map_err(io_error)
}

fn write_new_text(path: &Path, content: &str) -> Result<(), String> {
    fs::write(path, content).map_err(io_error)
}

fn atomic_write_text(path: &Path, content: &str) -> Result<(), String> {
    let parent = path.parent().ok_or("文件路径不正确。")?;
    fs::create_dir_all(parent).map_err(io_error)?;
    let file_name = path
        .file_name()
        .ok_or("文件路径不正确。")?
        .to_string_lossy();
    let temporary = parent.join(format!(".{}.{}.tmp", file_name, Uuid::new_v4()));
    let backup = parent.join(format!(".{}.{}.bak", file_name, Uuid::new_v4()));
    fs::write(&temporary, content).map_err(io_error)?;

    if path.exists() {
        if let Err(error) = fs::rename(path, &backup) {
            let _ = fs::remove_file(&temporary);
            return Err(io_error(error));
        }
    }

    if let Err(error) = fs::rename(&temporary, path) {
        if backup.exists() {
            let _ = fs::rename(&backup, path);
        }
        let _ = fs::remove_file(&temporary);
        return Err(io_error(error));
    }

    if backup.exists() {
        let _ = fs::remove_file(&backup);
    }
    Ok(())
}

fn atomic_write_json(path: &Path, value: &Value) -> Result<(), String> {
    let serialized = serde_json::to_string_pretty(value).map_err(io_error)?;
    atomic_write_text(path, &serialized)
}

fn read_json_or(path: &Path, fallback: Value) -> Result<Value, String> {
    if !path.exists() {
        return Ok(fallback);
    }
    let content = fs::read_to_string(path).map_err(io_error)?;
    serde_json::from_str(&content).map_err(|_| format!("无法读取本地文件：{}", path.display()))
}

fn source_project(raw: &Value) -> &Value {
    if let Some(project) = raw.get("project").filter(|value| value.is_object()) {
        return project;
    }
    if let Some(projects) = raw.get("projects").and_then(Value::as_array) {
        if let Some(project) = projects.first() {
            return project;
        }
    }
    raw
}

fn string_value(source: &Value, key: &str) -> String {
    source
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_string()
}

fn loose_string_value(source: &Value, key: &str) -> String {
    match source.get(key) {
        Some(Value::String(value)) => value.trim().to_string(),
        Some(Value::Number(value)) => value.to_string(),
        Some(Value::Array(values)) => values
            .iter()
            .filter_map(|item| item.as_str().map(str::trim))
            .filter(|item| !item.is_empty())
            .collect::<Vec<_>>()
            .join(" / "),
        Some(Value::Bool(value)) => value.to_string(),
        _ => String::new(),
    }
}

fn default_project_skills() -> Value {
    json!([])
}

fn imported_chapters(source: &Value) -> Vec<Value> {
    source
        .get("chapters")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
}

fn create_project_files(
    project_path: &Path,
    source: &Value,
    title: &str,
    project_id: &str,
) -> Result<(i64, i64), String> {
    fs::create_dir_all(project_path.join("chapters")).map_err(io_error)?;
    fs::create_dir_all(project_path.join("backups")).map_err(io_error)?;

    let chapters = imported_chapters(source);
    let chapters = if chapters.is_empty() {
        vec![json!({ "number": 1, "title": "第一章", "content": "" })]
    } else {
        chapters
    };
    let mut word_count = 0_i64;
    let mut chapter_metadata = Vec::new();
    for (index, chapter) in chapters.iter().enumerate() {
        let number = chapter
            .get("number")
            .and_then(Value::as_i64)
            .filter(|value| *value > 0)
            .unwrap_or((index + 1) as i64);
        let chapter_title = string_value(chapter, "title");
        let chapter_title = if chapter_title.is_empty() {
            format!("第 {} 章", number)
        } else {
            chapter_title
        };
        let content = string_value(chapter, "content");
        let goal = string_value(chapter, "goal");
        let summary = string_value(chapter, "summary");
        let chapter_id = {
            let value = string_value(chapter, "id");
            if value.is_empty() {
                format!("chapter_{}", Uuid::new_v4().simple())
            } else {
                value
            }
        };
        word_count += content.chars().count() as i64;
        let safe_title = sanitize_folder_name(&chapter_title);
        let file_name = format!("{:03}-{}.md", number, safe_title);
        let body = content;
        write_new_text(&project_path.join("chapters").join(&file_name), &body)?;
        chapter_metadata.push(json!({
          "id": chapter_id,
          "number": number,
          "title": chapter_title,
          "goal": goal,
          "summary": summary,
          "file": format!("chapters/{}", file_name)
        }));
    }

    let outline = source
        .get("outline")
        .filter(|value| !value.is_null())
        .cloned()
        .unwrap_or_else(|| {
            json!({
              "synopsis": "", "mainArc": "", "actPlan": "", "chapterPlan": "", "foreshadowPlan": ""
            })
        });
    let memory = source
        .get("memory")
        .filter(|value| !value.is_null())
        .cloned()
        .unwrap_or_else(|| json!([]));
    let memory_history = source
        .get("memoryHistory")
        .or_else(|| source.get("memory_history"))
        .filter(|value| !value.is_null())
        .cloned()
        .unwrap_or_else(|| json!([]));
    let skills = source
        .get("skills")
        .filter(|value| !value.is_null())
        .cloned()
        .unwrap_or_else(default_project_skills);
    let chat_messages = source
        .get("chatMessages")
        .filter(|value| !value.is_null())
        .cloned()
        .unwrap_or_else(|| json!([]));
    let active_chapter_id = {
        let value = loose_string_value(source, "activeChapterId");
        if value.is_empty() {
            chapter_metadata
                .first()
                .map(|chapter| string_value(chapter, "id"))
                .unwrap_or_default()
        } else {
            value
        }
    };
    let project_json = json!({
      "schema": "wenling-ai-local-project-v1",
      "id": project_id,
      "title": title,
      "genre": loose_string_value(source, "genre"),
      "style": loose_string_value(source, "style"),
      "premise": loose_string_value(source, "premise"),
      "seedContent": loose_string_value(source, "seedContent"),
      "volumeCount": loose_string_value(source, "volumeCount"),
      "chaptersPerVolume": loose_string_value(source, "chaptersPerVolume"),
      "targetWords": loose_string_value(source, "targetWords"),
      "activeChapterId": active_chapter_id,
      "skills": skills,
      "chatMessages": chat_messages,
      "createdAt": now_iso(),
      "updatedAt": now_iso(),
      "source": "local",
      "chapters": chapter_metadata
    });
    write_new_json(&project_path.join("project.json"), &project_json)?;
    write_new_json(&project_path.join("outline.json"), &outline)?;
    write_new_json(&project_path.join("memory.json"), &memory)?;
    write_new_json(&project_path.join("memory-history.json"), &memory_history)?;
    Ok((chapters.len() as i64, word_count))
}

fn create_project_from_source(
    app: &AppHandle,
    input: ProjectInput,
    user_id: &str,
    source: &Value,
) -> Result<LocalProject, String> {
    let title = input.title.trim();
    if title.is_empty() {
        return Err("小说名称不能为空。".into());
    }
    if title.chars().count() > 120 {
        return Err("小说名称不能超过 120 个字符。".into());
    }

    let connection = open_database(app)?;
    let root = workspace_root(app, &connection, user_id)?;
    let id = Uuid::new_v4().to_string();
    let folder_name = format!("{}-{}", sanitize_folder_name(title), &id[..8]);
    let project_path = root.join(folder_name);
    fs::create_dir_all(&project_path).map_err(io_error)?;

    let (chapter_count, word_count) = match create_project_files(&project_path, source, title, &id)
    {
        Ok(result) => result,
        Err(error) => {
            let _ = fs::remove_dir_all(&project_path);
            return Err(error);
        }
    };

    let now = now_iso();
    if let Err(error) = connection.execute(
    "
    INSERT INTO projects (id, user_id, title, genre, style, path, chapter_count, word_count, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ",
    params![
      id,
      user_id,
      title,
      input.genre.trim(),
      input.style.trim(),
      project_path.to_string_lossy(),
      chapter_count,
      word_count,
      now,
      now
    ],
  ) {
    let _ = fs::remove_dir_all(&project_path);
    return Err(io_error(error));
  }
    project_from_row(&connection, &id, user_id)
}

fn safe_project_file(project_path: &Path, relative_path: &str) -> Result<PathBuf, String> {
    let relative = Path::new(relative_path);
    if relative.is_absolute()
        || relative.components().any(|part| {
            matches!(
                part,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            )
        })
    {
        return Err("作品文件路径异常。".into());
    }
    Ok(project_path.join(relative))
}

fn chapter_file_name(number: i64, title: &str) -> String {
    format!("{:03}-{}.md", number.max(1), sanitize_folder_name(title))
}

fn fallback_chapter_metadata(project_path: &Path) -> Result<Vec<Value>, String> {
    let directory = project_path.join("chapters");
    if !directory.exists() {
        return Ok(Vec::new());
    }
    let mut files = fs::read_dir(directory)
        .map_err(io_error)?
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| path.extension().and_then(|value| value.to_str()) == Some("md"))
        .collect::<Vec<_>>();
    files.sort();
    Ok(files
        .iter()
        .enumerate()
        .map(|(index, path)| {
            let file_name = path
                .file_name()
                .and_then(|value| value.to_str())
                .unwrap_or("chapter.md");
            let stem = path
                .file_stem()
                .and_then(|value| value.to_str())
                .unwrap_or("");
            let mut segments = stem.splitn(2, '-');
            let number = segments
                .next()
                .and_then(|value| value.parse::<i64>().ok())
                .filter(|value| *value > 0)
                .unwrap_or((index + 1) as i64);
            let title = segments
                .next()
                .filter(|value| !value.trim().is_empty())
                .unwrap_or("未命名章节");
            json!({
              "id": format!("chapter_{}", Uuid::new_v4().simple()),
              "number": number,
              "title": title,
              "goal": "",
              "summary": "",
              "file": format!("chapters/{}", file_name)
            })
        })
        .collect())
}

fn chapter_metadata(project_json: &Value, project_path: &Path) -> Result<Vec<Value>, String> {
    if let Some(chapters) = project_json.get("chapters").and_then(Value::as_array) {
        return Ok(chapters.clone());
    }
    fallback_chapter_metadata(project_path)
}

fn document_from_project(project: &LocalProject) -> Result<ProjectDocument, String> {
    let project_path = PathBuf::from(&project.path);
    let project_json_path = project_path.join("project.json");
    let project_json = read_json_or(&project_json_path, json!({}))?;
    let metadata = chapter_metadata(&project_json, &project_path)?;
    let mut chapters = Vec::new();
    for (index, entry) in metadata.iter().enumerate() {
        let id = {
            let value = string_value(entry, "id");
            if value.is_empty() {
                format!("chapter_{}", Uuid::new_v4().simple())
            } else {
                value
            }
        };
        let number = entry
            .get("number")
            .and_then(Value::as_i64)
            .filter(|value| *value > 0)
            .unwrap_or((index + 1) as i64);
        let title = {
            let value = string_value(entry, "title");
            if value.is_empty() {
                format!("第 {} 章", number)
            } else {
                value
            }
        };
        let relative_file = {
            let value = string_value(entry, "file");
            if value.is_empty() {
                format!("chapters/{}", chapter_file_name(number, &title))
            } else {
                value
            }
        };
        let chapter_path = safe_project_file(&project_path, &relative_file)?;
        let content = if chapter_path.exists() {
            fs::read_to_string(chapter_path).map_err(io_error)?
        } else {
            String::new()
        };
        chapters.push(ChapterDocument {
            id,
            number,
            title,
            goal: string_value(entry, "goal"),
            summary: string_value(entry, "summary"),
            content,
        });
    }
    chapters.sort_by_key(|chapter| chapter.number);
    let outline = read_json_or(
        &project_path.join("outline.json"),
        json!({
          "synopsis": "", "mainArc": "", "actPlan": "", "chapterPlan": "", "foreshadowPlan": ""
        }),
    )?;
    let memory = read_json_or(&project_path.join("memory.json"), json!([]))?;
    let memory_history = read_json_or(&project_path.join("memory-history.json"), json!([]))?;
    Ok(ProjectDocument {
        id: project.id.clone(),
        title: {
            let value = string_value(&project_json, "title");
            if value.is_empty() {
                project.title.clone()
            } else {
                value
            }
        },
        genre: {
            let value = string_value(&project_json, "genre");
            if value.is_empty() {
                project.genre.clone()
            } else {
                value
            }
        },
        style: {
            let value = string_value(&project_json, "style");
            if value.is_empty() {
                project.style.clone()
            } else {
                value
            }
        },
        premise: string_value(&project_json, "premise"),
        seed_content: string_value(&project_json, "seedContent"),
        volume_count: loose_string_value(&project_json, "volumeCount"),
        chapters_per_volume: loose_string_value(&project_json, "chaptersPerVolume"),
        target_words: loose_string_value(&project_json, "targetWords"),
        outline,
        memory,
        memory_history,
        skills: project_json
            .get("skills")
            .cloned()
            .unwrap_or_else(default_project_skills),
        chat_messages: project_json
            .get("chatMessages")
            .cloned()
            .unwrap_or_else(|| json!([])),
        chapters,
        updated_at: project.updated_at.clone(),
    })
}

fn update_project_index(
    connection: &Connection,
    project: &LocalProject,
    document: &ProjectDocument,
    user_id: &str,
) -> Result<(), String> {
    let word_count = document
        .chapters
        .iter()
        .map(|chapter| chapter.content.chars().count() as i64)
        .sum::<i64>();
    let now = now_iso();
    connection
        .execute(
            "
      UPDATE projects
      SET title = ?, genre = ?, style = ?, chapter_count = ?, word_count = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
      ",
            params![
                document.title,
                document.genre,
                document.style,
                document.chapters.len() as i64,
                word_count,
                now,
                project.id,
                user_id
            ],
        )
        .map_err(io_error)?;
    Ok(())
}

fn write_document_metadata(
    project: &LocalProject,
    project_json: &mut Value,
    chapters: &[Value],
) -> Result<(), String> {
    let object = project_json
        .as_object_mut()
        .ok_or("作品信息文件格式不正确。")?;
    object.insert("id".into(), Value::String(project.id.clone()));
    object.insert("updatedAt".into(), Value::String(now_iso()));
    object.insert("chapters".into(), Value::Array(chapters.to_vec()));
    atomic_write_json(
        &PathBuf::from(&project.path).join("project.json"),
        project_json,
    )
}

fn save_chapter_document(
    app: &AppHandle,
    project_id: &str,
    user_id: &str,
    input: ChapterInput,
) -> Result<ProjectDocument, String> {
    if input.number <= 0 {
        return Err("章节序号必须大于 0。".into());
    }
    let connection = open_database(app)?;
    let project = project_from_row(&connection, project_id.trim(), user_id.trim())?;
    let project_path = PathBuf::from(&project.path);
    let mut project_json = read_json_or(&project_path.join("project.json"), json!({}))?;
    let mut chapters = chapter_metadata(&project_json, &project_path)?;
    let chapter_id = if input.id.trim().is_empty() {
        format!("chapter_{}", Uuid::new_v4().simple())
    } else {
        input.id.trim().to_string()
    };
    let existing_index = chapters
        .iter()
        .position(|chapter| string_value(chapter, "id") == chapter_id);
    let existing_file = existing_index
        .and_then(|index| chapters.get(index))
        .map(|chapter| string_value(chapter, "file"))
        .filter(|file| !file.is_empty());
    let title = if input.title.trim().is_empty() {
        format!("第 {} 章", input.number)
    } else {
        input.title.trim().to_string()
    };
    let relative_file = existing_file
        .unwrap_or_else(|| format!("chapters/{}", chapter_file_name(input.number, &title)));
    let chapter_path = safe_project_file(&project_path, &relative_file)?;
    atomic_write_text(&chapter_path, &input.content)?;
    let metadata = json!({
      "id": chapter_id,
      "number": input.number,
      "title": title,
      "goal": input.goal.trim(),
      "summary": input.summary.trim(),
      "file": relative_file
    });
    if let Some(index) = existing_index {
        chapters[index] = metadata;
    } else {
        chapters.push(metadata);
    }
    chapters.sort_by_key(|chapter| {
        chapter
            .get("number")
            .and_then(Value::as_i64)
            .unwrap_or(i64::MAX)
    });
    write_document_metadata(&project, &mut project_json, &chapters)?;
    let document = document_from_project(&project)?;
    update_project_index(&connection, &project, &document, user_id)?;
    document_from_project(&project)
}

fn delete_chapter_document(
    app: &AppHandle,
    project_id: &str,
    user_id: &str,
    chapter_id: &str,
) -> Result<ProjectDocument, String> {
    let connection = open_database(app)?;
    let project = project_from_row(&connection, project_id.trim(), user_id.trim())?;
    let project_path = PathBuf::from(&project.path);
    let mut project_json = read_json_or(&project_path.join("project.json"), json!({}))?;
    let mut chapters = chapter_metadata(&project_json, &project_path)?;
    let index = chapters
        .iter()
        .position(|chapter| string_value(chapter, "id") == chapter_id.trim())
        .ok_or("找不到要删除的章节。")?;
    let deleted = chapters.remove(index);
    let relative_file = string_value(&deleted, "file");
    if !relative_file.is_empty() {
        let chapter_path = safe_project_file(&project_path, &relative_file)?;
        if chapter_path.exists() {
            let trash = project_path.join("backups").join("deleted-chapters");
            fs::create_dir_all(&trash).map_err(io_error)?;
            let file_name = chapter_path.file_name().ok_or("章节文件路径异常。")?;
            let target = trash.join(format!(
                "{}-{}",
                Utc::now().format("%Y%m%d%H%M%S"),
                file_name.to_string_lossy()
            ));
            fs::rename(chapter_path, target).map_err(io_error)?;
        }
    }
    write_document_metadata(&project, &mut project_json, &chapters)?;
    let document = document_from_project(&project)?;
    update_project_index(&connection, &project, &document, user_id)?;
    document_from_project(&project)
}

fn save_project_details_document(
    app: &AppHandle,
    project_id: &str,
    user_id: &str,
    input: ProjectDetailsInput,
) -> Result<ProjectDocument, String> {
    let title = input.title.trim();
    if title.is_empty() {
        return Err("小说名称不能为空。".into());
    }
    if title.chars().count() > 120 {
        return Err("小说名称不能超过 120 个字符。".into());
    }
    let connection = open_database(app)?;
    let project = project_from_row(&connection, project_id.trim(), user_id.trim())?;
    let project_path = PathBuf::from(&project.path);
    let mut project_json = read_json_or(&project_path.join("project.json"), json!({}))?;
    let chapters = chapter_metadata(&project_json, &project_path)?;
    let object = project_json
        .as_object_mut()
        .ok_or("作品信息文件格式不正确。")?;
    object.insert("title".into(), Value::String(title.to_string()));
    object.insert(
        "genre".into(),
        Value::String(input.genre.trim().to_string()),
    );
    object.insert(
        "style".into(),
        Value::String(input.style.trim().to_string()),
    );
    object.insert(
        "premise".into(),
        Value::String(input.premise.trim().to_string()),
    );
    object.insert(
        "seedContent".into(),
        Value::String(input.seed_content.trim().to_string()),
    );
    object.insert(
        "volumeCount".into(),
        Value::String(input.volume_count.trim().to_string()),
    );
    object.insert(
        "chaptersPerVolume".into(),
        Value::String(input.chapters_per_volume.trim().to_string()),
    );
    object.insert(
        "targetWords".into(),
        Value::String(input.target_words.trim().to_string()),
    );
    if !input.skills.is_null() {
        object.insert("skills".into(), input.skills);
    }
    if !input.chat_messages.is_null() {
        object.insert("chatMessages".into(), input.chat_messages);
    }
    if !input.outline.is_null() {
        atomic_write_json(&project_path.join("outline.json"), &input.outline)?;
    }
    if !input.memory.is_null() {
        atomic_write_json(&project_path.join("memory.json"), &input.memory)?;
    }
    if !input.memory_history.is_null() {
        atomic_write_json(
            &project_path.join("memory-history.json"),
            &input.memory_history,
        )?;
    }
    write_document_metadata(&project, &mut project_json, &chapters)?;
    let document = document_from_project(&project)?;
    update_project_index(&connection, &project, &document, user_id)?;
    document_from_project(&project)
}

fn default_provider() -> String {
    "openai-compatible".into()
}

fn default_temperature() -> String {
    "0.78".into()
}

fn default_max_tokens() -> String {
    "1800".into()
}

fn default_api_settings() -> LocalApiSettings {
    LocalApiSettings {
        provider: default_provider(),
        base_url: String::new(),
        endpoint: String::new(),
        model: String::new(),
        temperature: default_temperature(),
        max_tokens: default_max_tokens(),
        api_key_configured: false,
        api_key: String::new(),
        updated_at: String::new(),
    }
}

fn client_settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("client-settings.json"))
}

fn read_client_settings(app: &AppHandle) -> Result<ClientSettingsFile, String> {
    let path = client_settings_path(app)?;
    if !path.exists() {
        return Ok(ClientSettingsFile {
            schema: "wenling-ai-client-settings-v1".into(),
            api_by_user: BTreeMap::new(),
        });
    }
    let content = fs::read_to_string(&path).map_err(io_error)?;
    let mut settings: ClientSettingsFile = serde_json::from_str(&content)
        .map_err(|_| format!("无法读取客户端设置文件：{}", path.display()))?;
    if settings.schema.trim().is_empty() {
        settings.schema = "wenling-ai-client-settings-v1".into();
    }
    Ok(settings)
}

fn write_client_settings(app: &AppHandle, settings: &ClientSettingsFile) -> Result<(), String> {
    let path = client_settings_path(app)?;
    let value = serde_json::to_value(settings).map_err(io_error)?;
    atomic_write_json(&path, &value)
}

fn legacy_api_settings(app: &AppHandle, user_id: &str) -> Result<Option<LocalApiSettings>, String> {
    let connection = open_database(app)?;
    connection
        .query_row(
            "
      SELECT provider, base_url, model, temperature, max_tokens, updated_at
      FROM local_api_settings WHERE user_id = ?
      ",
            [user_id],
            |row| {
                Ok(LocalApiSettings {
                    provider: row.get(0)?,
                    base_url: row.get(1)?,
                    endpoint: String::new(),
                    model: row.get(2)?,
                    temperature: row.get(3)?,
                    max_tokens: row.get(4)?,
                    api_key_configured: false,
                    api_key: String::new(),
                    updated_at: row.get(5)?,
                })
            },
        )
        .optional()
        .map_err(io_error)
}

fn save_api_settings_file(
    app: &AppHandle,
    user_id: &str,
    settings: LocalApiSettings,
) -> Result<(), String> {
    let mut file = read_client_settings(app)?;
    file.api_by_user.insert(user_id.to_string(), settings);
    write_client_settings(app, &file)
}

fn normalize_stored_api_settings(settings: &mut LocalApiSettings) {
    settings.endpoint = String::new();
    settings.api_key = settings.api_key.trim().to_string();
    settings.api_key_configured = !settings.api_key.is_empty();
}

fn public_api_settings(mut settings: LocalApiSettings) -> LocalApiSettings {
    normalize_stored_api_settings(&mut settings);
    settings.api_key = String::new();
    settings
}

fn read_stored_api_settings(app: &AppHandle, user_id: &str) -> Result<LocalApiSettings, String> {
    let user_id = user_id.trim();
    if user_id.is_empty() {
        return Err("本地用户标识不能为空。".into());
    }
    let file = read_client_settings(app)?;
    let mut settings = if let Some(settings) = file.api_by_user.get(user_id) {
        settings.clone()
    } else if let Some(mut settings) = legacy_api_settings(app, user_id)? {
        normalize_stored_api_settings(&mut settings);
        save_api_settings_file(app, user_id, settings.clone())?;
        settings
    } else {
        default_api_settings()
    };
    normalize_stored_api_settings(&mut settings);
    Ok(settings)
}

fn get_local_api_settings(app: &AppHandle, user_id: &str) -> Result<LocalApiSettings, String> {
    read_stored_api_settings(app, user_id).map(public_api_settings)
}

fn save_local_api_settings(
    app: &AppHandle,
    user_id: &str,
    input: LocalApiSettingsInput,
) -> Result<LocalApiSettings, String> {
    let user_id = user_id.trim();
    if user_id.is_empty() {
        return Err("本地用户标识不能为空。".into());
    }
    let provider = if input.provider.trim().is_empty() {
        "openai-compatible"
    } else {
        input.provider.trim()
    };
    if provider != "openai-compatible" {
        return Err("当前客户端仅支持 OpenAI 兼容接口。".into());
    }
    let temperature = if input.temperature.trim().is_empty() {
        "0.78"
    } else {
        input.temperature.trim()
    };
    let temperature_number = temperature
        .parse::<f64>()
        .map_err(|_| "Temperature 必须是数字。".to_string())?;
    if !(0.0..=2.0).contains(&temperature_number) {
        return Err("Temperature 必须在 0 到 2 之间。".into());
    }
    let max_tokens = if input.max_tokens.trim().is_empty() {
        "1800"
    } else {
        input.max_tokens.trim()
    };
    let max_tokens_number = max_tokens
        .parse::<i64>()
        .map_err(|_| "Max Tokens 必须是整数。".to_string())?;
    if !(128..=32000).contains(&max_tokens_number) {
        return Err("Max Tokens 必须在 128 到 32000 之间。".into());
    }
    let now = now_iso();

    let existing = read_stored_api_settings(app, user_id)?;
    let api_key = if input.clear_api_key {
        String::new()
    } else if !input.api_key.trim().is_empty() {
        input.api_key.trim().to_string()
    } else {
        existing.api_key
    };
    let api_key_configured = !api_key.is_empty();
    save_api_settings_file(
        app,
        user_id,
        LocalApiSettings {
            provider: provider.into(),
            base_url: input.base_url.trim().to_string(),
            endpoint: String::new(),
            model: input.model.trim().to_string(),
            temperature: temperature.into(),
            max_tokens: max_tokens.into(),
            api_key_configured,
            api_key,
            updated_at: now,
        },
    )?;
    get_local_api_settings(app, user_id)
}

fn chat_completions_url(base_url: &str, endpoint: &str) -> Result<String, String> {
    let base = base_url.trim().trim_end_matches('/');
    if base.is_empty() {
        return Err("请填写 API 地址。".into());
    }
    if base.ends_with("/chat/completions") {
        return Ok(base.to_string());
    }
    let configured_endpoint = endpoint.trim().trim_matches('/');
    if configured_endpoint.is_empty() {
        return Ok(format!("{}/chat/completions", base));
    }
    let route = if base.ends_with("/v1") && configured_endpoint.starts_with("v1/") {
        configured_endpoint.trim_start_matches("v1/")
    } else {
        configured_endpoint
    };
    Ok(format!("{}/{}", base, route))
}

fn compact_api_error(text: &str) -> String {
    let compact = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if compact.chars().count() > 500 {
        format!("{}...", compact.chars().take(500).collect::<String>())
    } else {
        compact
    }
}

fn format_model_http_error(status: reqwest::StatusCode, body: &str) -> String {
    if status.as_u16() == 524 {
        return "外部模型服务响应超时（HTTP 524）。模型网关等待上游响应超过期限；请重试，或缩短预设内容、降低 Max Tokens、改用更稳定的模型。".into();
    }
    let detail = compact_api_error(body);
    if detail.is_empty() {
        format!("接口返回 HTTP {}。", status)
    } else {
        format!("接口返回 HTTP {}：{}", status, detail)
    }
}

fn api_debug_log_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("api-debug.log"))
}

fn append_api_debug_log(app: &AppHandle, event: Value) {
    let path = match api_debug_log_path(app) {
        Ok(path) => path,
        Err(_) => return,
    };
    let mut object = event.as_object().cloned().unwrap_or_default();
    object.insert("time".into(), json!(now_iso()));
    let line = match serde_json::to_string(&Value::Object(object)) {
        Ok(line) => line,
        Err(_) => return,
    };
    if let Ok(metadata) = fs::metadata(&path) {
        if metadata.len() > 2_000_000 {
            let _ = fs::rename(&path, path.with_extension("log.1"));
        }
    }
    if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true).open(&path) {
        let _ = writeln!(file, "{}", line);
    }
}

fn payload_debug_summary(payload: &Value) -> Value {
    let messages = payload
        .get("messages")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let first_message = messages.first().cloned().unwrap_or(Value::Null);
    let first_content = text_from_value(first_message.get("content").unwrap_or(&Value::Null));
    json!({
      "model": payload.get("model").and_then(Value::as_str).unwrap_or_default(),
      "temperature": payload.get("temperature").cloned().unwrap_or(Value::Null),
      "maxTokens": payload.get("max_tokens").cloned().unwrap_or(Value::Null),
      "stream": payload.get("stream").cloned().unwrap_or(Value::Null),
      "hasResponseFormat": payload.get("response_format").is_some(),
      "messages": messages.len(),
      "firstMessageRole": first_message.get("role").and_then(Value::as_str).unwrap_or_default(),
      "firstMessageChars": first_content.chars().count(),
      "firstMessagePreview": compact_api_error(&first_content).chars().take(800).collect::<String>()
    })
}

fn reqwest_error_detail(error: reqwest::Error) -> String {
    let mut detail = error.to_string();
    let mut source = error.source();
    while let Some(current) = source {
        let message = current.to_string();
        if !message.is_empty() && !detail.contains(&message) {
            detail.push_str("；");
            detail.push_str(&message);
        }
        source = current.source();
    }
    detail
}

async fn post_openai_compatible(
    app: &AppHandle,
    url: String,
    api_key: &str,
    payload: Value,
    timeout: Duration,
) -> Result<String, String> {
    append_api_debug_log(
        app,
        json!({
          "phase": "request",
          "url": url.clone(),
          "timeoutSeconds": timeout.as_secs(),
          "payload": payload_debug_summary(&payload)
        }),
    );
    let client = reqwest::Client::builder()
        .timeout(timeout)
        .build()
        .map_err(io_error)?;
    let response = client
        .post(&url)
        .bearer_auth(api_key)
        .json(&payload)
        .send()
        .await
        .map_err(|error| {
            let detail = reqwest_error_detail(error);
            append_api_debug_log(
                app,
                json!({
                  "phase": "send_error",
                  "url": url.clone(),
                  "error": detail.clone()
                }),
            );
            format!("模型请求失败：{}", detail)
        })?;
    let status = response.status();
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .to_string();
    let body = response.text().await.unwrap_or_default();
    append_api_debug_log(
        app,
        json!({
          "phase": "response",
          "url": url.clone(),
          "status": status.as_u16(),
          "contentType": content_type,
          "bodyPreview": compact_api_error(&body)
        }),
    );
    if !status.is_success() {
        return Err(format_model_http_error(status, &body));
    }
    Ok(body)
}

async fn generate_openai_compatible_text(
    app: &AppHandle,
    base_url: &str,
    endpoint: &str,
    api_key: &str,
    payload: Value,
    timeout: Duration,
) -> Result<String, String> {
    let url = chat_completions_url(base_url, endpoint)?;
    let body = post_openai_compatible(app, url.clone(), api_key, payload, timeout).await?;
    match generated_text_from_response(&body) {
        Ok(text) => {
            append_api_debug_log(
                app,
                json!({
                  "phase": "parsed_text",
                  "url": url.clone(),
                  "textChars": text.chars().count(),
                  "textPreview": compact_api_error(&text)
                }),
            );
            Ok(text)
        }
        Err(error) => {
            append_api_debug_log(
                app,
                json!({
                  "phase": "parse_error",
                  "url": url.clone(),
                  "error": error.clone()
                }),
            );
            Err(error)
        }
    }
}

fn text_from_value(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        Value::Array(items) => items
            .iter()
            .map(|item| {
                item.get("text")
                    .and_then(Value::as_str)
                    .or_else(|| item.get("content").and_then(Value::as_str))
                    .or_else(|| item.as_str())
                    .unwrap_or_default()
            })
            .filter(|text| !text.trim().is_empty())
            .collect::<Vec<_>>()
            .join(""),
        _ => String::new(),
    }
}

fn generated_text_from_response(body: &str) -> Result<String, String> {
    let response: Value = serde_json::from_str(body).map_err(|_| {
        let detail = compact_api_error(body);
        if detail.is_empty() {
            "接口返回为空，不是 OpenAI 兼容 JSON。".to_string()
        } else {
            format!("接口返回的整体内容不是 OpenAI 兼容 JSON：{}", detail)
        }
    })?;
    let content = response
        .pointer("/choices/0/message/content")
        .map(text_from_value)
        .filter(|text| !text.trim().is_empty())
        .or_else(|| {
            response
                .pointer("/choices/0/text")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .or_else(|| {
            response
                .pointer("/choices/0/delta/content")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .or_else(|| {
            response
                .get("output_text")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .or_else(|| {
            response
                .pointer("/output/0/content/0/text")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .or_else(|| {
            response
                .get("text")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .unwrap_or_default()
        .trim()
        .to_string();
    if content.is_empty() {
        let detail = compact_api_error(body);
        return Err(if detail.is_empty() {
            "模型没有返回可插入的正文。".into()
        } else {
            format!("模型没有返回可插入的正文。接口响应：{}", detail)
        });
    }
    Ok(content)
}

fn generated_delta_from_stream_value(value: &Value) -> Result<String, String> {
    if let Some(message) = value
        .pointer("/error/message")
        .and_then(Value::as_str)
        .filter(|message| !message.trim().is_empty())
    {
        return Err(message.to_string());
    }
    Ok(value
        .pointer("/choices/0/delta/content")
        .map(text_from_value)
        .filter(|text| !text.is_empty())
        .or_else(|| {
            value
                .pointer("/choices/0/message/content")
                .map(text_from_value)
                .filter(|text| !text.is_empty())
        })
        .or_else(|| {
            value
                .pointer("/choices/0/text")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .or_else(|| {
            value
                .get("output_text")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .or_else(|| {
            value
                .get("text")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .or_else(|| {
            value
                .get("delta")
                .map(text_from_value)
                .filter(|text| !text.is_empty())
        })
        .or_else(|| {
            value
                .pointer("/output/0/content/0/text")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .unwrap_or_default())
}

#[cfg(test)]
mod stream_response_tests {
    use super::*;

    #[test]
    fn extracts_chat_completion_delta() {
        let value = json!({ "choices": [{ "delta": { "content": "正文" } }] });
        assert_eq!(generated_delta_from_stream_value(&value).unwrap(), "正文");
    }

    #[test]
    fn extracts_top_level_delta() {
        let value = json!({ "type": "response.output_text.delta", "delta": "片段" });
        assert_eq!(generated_delta_from_stream_value(&value).unwrap(), "片段");
    }

    #[test]
    fn extracts_output_content_text() {
        let value = json!({ "output": [{ "content": [{ "text": "结果" }] }] });
        assert_eq!(generated_delta_from_stream_value(&value).unwrap(), "结果");
    }

    #[test]
    fn does_not_insert_reasoning_as_prose() {
        let value = json!({ "choices": [{ "delta": { "reasoning_content": "内部推理" } }] });
        assert!(generated_delta_from_stream_value(&value).unwrap().is_empty());
    }
}

fn emit_generation_stream(app: &AppHandle, request_id: &str, delta: &str, done: bool, error: &str) {
    let _ = app.emit(
        "local-generation-stream",
        json!({
          "requestId": request_id,
          "delta": delta,
          "done": done,
          "error": error
        }),
    );
}

fn consume_stream_line(
    line: &str,
    accumulated_text: &mut String,
) -> Result<Option<String>, String> {
    let trimmed = line.trim();
    if !trimmed.starts_with("data:") {
        return Ok(None);
    }
    let data = trimmed.trim_start_matches("data:").trim();
    if data.is_empty() || data == "[DONE]" {
        return Ok(None);
    }
    let value: Value = serde_json::from_str(data).map_err(|error| {
        format!(
            "流式片段不是有效 JSON：{}；片段：{}",
            error,
            compact_api_error(data)
        )
    })?;
    let delta = generated_delta_from_stream_value(&value)?;
    if delta.is_empty() {
        return Ok(None);
    }
    accumulated_text.push_str(&delta);
    Ok(Some(delta))
}

async fn post_openai_compatible_stream(
    app: &AppHandle,
    request_id: &str,
    url: String,
    api_key: &str,
    payload: Value,
    timeout: Duration,
) -> Result<String, String> {
    append_api_debug_log(
        app,
        json!({
          "phase": "request",
          "url": url.clone(),
          "timeoutSeconds": timeout.as_secs(),
          "payload": payload_debug_summary(&payload)
        }),
    );
    let client = reqwest::Client::builder()
        .timeout(timeout)
        .build()
        .map_err(io_error)?;
    let mut response = client
        .post(&url)
        .bearer_auth(api_key)
        .json(&payload)
        .send()
        .await
        .map_err(|error| {
            let detail = reqwest_error_detail(error);
            append_api_debug_log(
                app,
                json!({
                  "phase": "send_error",
                  "url": url.clone(),
                  "error": detail.clone()
                }),
            );
            format!("模型请求失败：{}", detail)
        })?;
    let status = response.status();
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .to_string();
    append_api_debug_log(
        app,
        json!({
          "phase": "response_start",
          "url": url.clone(),
          "status": status.as_u16(),
          "contentType": content_type
        }),
    );
    if !status.is_success() {
        let body = response.text().await.unwrap_or_default();
        let detail = compact_api_error(&body);
        append_api_debug_log(
            app,
            json!({
              "phase": "response",
              "url": url.clone(),
              "status": status.as_u16(),
              "contentType": content_type,
              "bodyPreview": detail
            }),
        );
        return Err(format_model_http_error(status, &detail));
    }

    let mut buffer = String::new();
    let mut raw_body = String::new();
    let mut text = String::new();
    let mut saw_stream_line = false;
    while let Some(chunk) = response.chunk().await.map_err(|error| {
        let detail = reqwest_error_detail(error);
        append_api_debug_log(
            app,
            json!({
              "phase": "stream_error",
              "url": url.clone(),
              "error": detail.clone()
            }),
        );
        format!("流式读取失败：{}", detail)
    })? {
        let chunk_text = String::from_utf8_lossy(&chunk);
        raw_body.push_str(&chunk_text);
        buffer.push_str(&chunk_text);
        while let Some(index) = buffer.find('\n') {
            let line = buffer[..index].trim_end_matches('\r').to_string();
            buffer = buffer[index + 1..].to_string();
            if line.trim().starts_with("data:") {
                saw_stream_line = true;
            }
            if let Some(delta) = consume_stream_line(&line, &mut text)? {
                emit_generation_stream(app, request_id, &delta, false, "");
            }
        }
    }
    if !buffer.trim().is_empty() {
        if buffer.trim().starts_with("data:") {
            saw_stream_line = true;
        }
        if let Some(delta) = consume_stream_line(&buffer, &mut text)? {
            emit_generation_stream(app, request_id, &delta, false, "");
        }
    }

    if text.trim().is_empty() && !saw_stream_line {
        text = generated_text_from_response(&raw_body)?;
        emit_generation_stream(app, request_id, &text, false, "");
    }
    let text = text.trim().to_string();
    if text.is_empty() {
        append_api_debug_log(
            app,
            json!({
              "phase": "empty_stream_text",
              "url": url.clone(),
              "sawStreamLine": saw_stream_line,
              "rawBodyPreview": compact_api_error(&raw_body)
            }),
        );
        return Err("模型没有返回可插入的正文。".into());
    }
    append_api_debug_log(
        app,
        json!({
          "phase": "parsed_text",
          "url": url.clone(),
          "textChars": text.chars().count(),
          "textPreview": compact_api_error(&text)
        }),
    );
    emit_generation_stream(app, request_id, "", true, "");
    Ok(text)
}

async fn generate_openai_compatible_text_stream(
    app: &AppHandle,
    request_id: &str,
    base_url: &str,
    endpoint: &str,
    api_key: &str,
    mut payload: Value,
    timeout: Duration,
) -> Result<String, String> {
    let url = chat_completions_url(base_url, endpoint)?;
    let mut stream_payload = payload.clone();
    stream_payload["stream"] = json!(true);
    match post_openai_compatible_stream(app, request_id, url, api_key, stream_payload, timeout).await {
        Ok(text) => Ok(text),
        Err(error) if error.contains("模型没有返回可插入的正文") => {
            append_api_debug_log(
                app,
                json!({
                  "phase": "stream_empty_fallback",
                  "error": error.clone()
                }),
            );
            payload["stream"] = json!(false);
            match generate_openai_compatible_text(app, base_url, endpoint, api_key, payload, timeout).await {
                Ok(text) => {
                    emit_generation_stream(app, request_id, &text, false, "");
                    emit_generation_stream(app, request_id, "", true, "");
                    Ok(text)
                }
                Err(fallback_error) => {
                    let detail = format!("流式响应未返回正文，非流式重试也失败：{}", fallback_error);
                    emit_generation_stream(app, request_id, "", true, &detail);
                    Err(detail)
                }
            }
        }
        Err(error) => {
            emit_generation_stream(app, request_id, "", true, &error);
            Err(error)
        }
    }
}

#[tauri::command]
async fn test_api_connection(
    app: AppHandle,
    input: ApiConnectionTestInput,
) -> Result<ApiConnectionTestResult, String> {
    let stored = if input.user_id.trim().is_empty() {
        None
    } else {
        Some(read_stored_api_settings(&app, &input.user_id)?)
    };
    let api_key = if input.api_key.trim().is_empty() {
        stored
            .as_ref()
            .map(|settings| settings.api_key.trim().to_string())
            .unwrap_or_default()
    } else {
        input.api_key.trim().to_string()
    };
    if api_key.is_empty() {
        return Err("请先输入 API Key 再测试连接。".into());
    }
    let model = if input.model.trim().is_empty() {
        stored
            .as_ref()
            .map(|settings| settings.model.trim().to_string())
            .unwrap_or_default()
    } else {
        input.model.trim().to_string()
    };
    if model.is_empty() {
        return Err("请填写模型名称再测试连接。".into());
    }
    let base_url = if input.base_url.trim().is_empty() {
        stored
            .as_ref()
            .map(|settings| settings.base_url.trim().to_string())
            .unwrap_or_default()
    } else {
        input.base_url.trim().to_string()
    };
    let endpoint = if input.endpoint.trim().is_empty() {
        stored
            .as_ref()
            .map(|settings| settings.endpoint.trim().to_string())
            .unwrap_or_default()
    } else {
        input.endpoint.trim().to_string()
    };
    generate_openai_compatible_text(
        &app,
        &base_url,
        &endpoint,
        &api_key,
        json!({
          "model": model,
          "messages": [{ "role": "user", "content": "Reply only: OK" }],
          "max_tokens": 1,
          "temperature": 0,
          "stream": false
        }),
        Duration::from_secs(25),
    )
    .await?;
    Ok(ApiConnectionTestResult {
        message: "连接测试成功。".into(),
    })
}

#[tauri::command]
async fn generate_local_text(
    app: AppHandle,
    user_id: String,
    input: LocalGenerationInput,
) -> Result<LocalGenerationResult, String> {
    let user_id = user_id.trim();
    if user_id.is_empty() {
        return Err("本地用户标识不能为空。".into());
    }
    let prompt = input.prompt.trim();
    if prompt.is_empty() {
        return Err("请先填写生成指令。".into());
    }
    if prompt.chars().count() > 60_000 {
        return Err("本次生成上下文过长，请缩短正文或记忆库内容。".into());
    }
    let settings = read_stored_api_settings(&app, user_id)?;
    if settings.base_url.trim().is_empty() || settings.model.trim().is_empty() {
        return Err("请先在 API 设置中填写 API 地址和模型名称。".into());
    }
    let api_key = settings.api_key.trim();
    if api_key.is_empty() {
        return Err("请先在 API 设置中填写并保存 API Key。".into());
    }
    let temperature = input.temperature.unwrap_or_else(|| {
        settings
            .temperature
            .parse::<f64>()
            .unwrap_or(0.78)
    }).clamp(0.0, 2.0);
    let max_tokens = input.max_tokens.unwrap_or_else(|| {
        settings
            .max_tokens
            .parse::<i64>()
            .unwrap_or(1800)
    }).clamp(128, 32_000);
    let payload = json!({
      "model": settings.model.clone(),
      "messages": [{ "role": "user", "content": prompt }],
      "temperature": temperature,
      "max_tokens": max_tokens,
      "stream": false
    });
    let text = generate_openai_compatible_text(
        &app,
        &settings.base_url,
        &settings.endpoint,
        api_key,
        payload,
        Duration::from_secs(MODEL_REQUEST_TIMEOUT_SECONDS),
    )
    .await?;
    Ok(LocalGenerationResult {
        text,
        model: settings.model,
    })
}

#[tauri::command]
async fn generate_local_text_stream(
    app: AppHandle,
    user_id: String,
    input: LocalGenerationInput,
    request_id: String,
) -> Result<LocalGenerationResult, String> {
    let user_id = user_id.trim();
    if user_id.is_empty() {
        return Err("本地用户标识不能为空。".into());
    }
    let request_id = request_id.trim();
    if request_id.is_empty() {
        return Err("缺少流式请求 ID。".into());
    }
    let prompt = input.prompt.trim();
    if prompt.is_empty() {
        return Err("请先填写生成指令。".into());
    }
    if prompt.chars().count() > 60_000 {
        return Err("本次生成上下文过长，请缩短正文或记忆库内容。".into());
    }
    let settings = read_stored_api_settings(&app, user_id)?;
    if settings.base_url.trim().is_empty() || settings.model.trim().is_empty() {
        return Err("请先在 API 设置中填写 API 地址和模型名称。".into());
    }
    let api_key = settings.api_key.trim();
    if api_key.is_empty() {
        return Err("请先在 API 设置中填写并保存 API Key。".into());
    }
    let temperature = input.temperature.unwrap_or_else(|| {
        settings
            .temperature
            .parse::<f64>()
            .unwrap_or(0.78)
    }).clamp(0.0, 2.0);
    let max_tokens = input.max_tokens.unwrap_or_else(|| {
        settings
            .max_tokens
            .parse::<i64>()
            .unwrap_or(1800)
    }).clamp(128, 32_000);
    let payload = json!({
      "model": settings.model.clone(),
      "messages": [{ "role": "user", "content": prompt }],
      "temperature": temperature,
      "max_tokens": max_tokens,
      "stream": true
    });
    let text = generate_openai_compatible_text_stream(
        &app,
        request_id,
        &settings.base_url,
        &settings.endpoint,
        api_key,
        payload,
        Duration::from_secs(MODEL_REQUEST_TIMEOUT_SECONDS),
    )
    .await?;
    Ok(LocalGenerationResult {
        text,
        model: settings.model,
    })
}

#[tauri::command]
fn save_local_text_file(path: String, contents: String, extension: String) -> Result<(), String> {
    if contents.len() > 10_000_000 {
        return Err("导出内容过大，无法保存。".into());
    }
    let extension = extension.trim().trim_start_matches('.').to_ascii_lowercase();
    if extension != "json" && extension != "md" {
        return Err("不支持的导出文件类型。".into());
    }
    let mut target = PathBuf::from(path.trim());
    if target.as_os_str().is_empty() {
        return Err("未选择保存位置。".into());
    }
    if target.extension().is_none() {
        target.set_extension(&extension);
    }
    let target_extension = target
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    if target_extension != extension {
        return Err(format!("请选择 .{} 文件。", extension));
    }
    let parent = target.parent().ok_or("无法定位保存目录。")?;
    fs::create_dir_all(parent).map_err(io_error)?;
    fs::write(target, contents.as_bytes()).map_err(io_error)
}

#[tauri::command]
fn get_api_settings(app: AppHandle, user_id: String) -> Result<LocalApiSettings, String> {
    get_local_api_settings(&app, &user_id)
}

#[tauri::command]
fn save_api_settings(
    app: AppHandle,
    user_id: String,
    input: LocalApiSettingsInput,
) -> Result<LocalApiSettings, String> {
    save_local_api_settings(&app, &user_id, input)
}

#[tauri::command]
fn reveal_api_key(app: AppHandle, user_id: String) -> Result<ApiKeyRevealResult, String> {
    let settings = read_stored_api_settings(&app, &user_id)?;
    if settings.api_key.trim().is_empty() {
        return Err("本机没有保存 API Key。".into());
    }
    Ok(ApiKeyRevealResult {
        api_key: settings.api_key,
    })
}

#[tauri::command]
fn load_workspace(app: AppHandle, user_id: String) -> Result<WorkspacePayload, String> {
    let connection = open_database(&app)?;
    let root = configured_workspace_root(&app, &connection, &user_id)?;
    Ok(WorkspacePayload {
        workspace_path: root
            .as_ref()
            .map(|path| path.to_string_lossy().to_string())
            .unwrap_or_default(),
        is_configured: root.is_some(),
        projects: list_projects(&connection, &user_id)?,
        migrated_project_count: 0,
    })
}

#[tauri::command]
fn set_workspace(
    app: AppHandle,
    path: String,
    user_id: String,
    copy_existing: bool,
) -> Result<WorkspacePayload, String> {
    if user_id.trim().is_empty() {
        return Err("本地用户标识不能为空。".into());
    }
    let root = ensure_workspace(Path::new(path.trim()))?;
    let mut connection = open_database(&app)?;
    let previous_root = configured_workspace_root(&app, &connection, &user_id)?;
    let migrated_project_count = match previous_root {
        Some(previous_root) if copy_existing && previous_root != root => {
            copy_generation_jobs(&previous_root, &root)?;
            migrate_existing_projects(&mut connection, &user_id, &root)?
        }
        _ => 0,
    };
    set_setting(
        &connection,
        &workspace_key(&user_id),
        &root.to_string_lossy(),
    )?;
    Ok(WorkspacePayload {
        workspace_path: root.to_string_lossy().to_string(),
        is_configured: true,
        projects: list_projects(&connection, &user_id)?,
        migrated_project_count,
    })
}

#[tauri::command]
fn load_generation_jobs(app: AppHandle, user_id: String) -> Result<Value, String> {
    let connection = open_database(&app)?;
    let path = generation_jobs_path(&app, &connection, user_id.trim())?;
    read_json_or(
        &path,
        json!({
            "schema": "wenling-generation-jobs-v1",
            "concurrency": 1,
            "jobs": [],
            "updatedAt": now_iso()
        }),
    )
}

#[tauri::command]
fn save_generation_jobs(
    app: AppHandle,
    user_id: String,
    input: GenerationJobsInput,
) -> Result<Value, String> {
    let connection = open_database(&app)?;
    let path = generation_jobs_path(&app, &connection, user_id.trim())?;
    atomic_write_json(&path, &input.jobs)?;
    Ok(input.jobs)
}

#[tauri::command]
fn load_project(
    app: AppHandle,
    project_id: String,
    user_id: String,
) -> Result<ProjectDocument, String> {
    let connection = open_database(&app)?;
    let project = project_from_row(&connection, project_id.trim(), user_id.trim())?;
    document_from_project(&project)
}

#[tauri::command]
fn save_project_details(
    app: AppHandle,
    project_id: String,
    user_id: String,
    input: ProjectDetailsInput,
) -> Result<ProjectDocument, String> {
    save_project_details_document(&app, &project_id, &user_id, input)
}

#[tauri::command]
fn save_chapter(
    app: AppHandle,
    project_id: String,
    user_id: String,
    input: ChapterInput,
) -> Result<ProjectDocument, String> {
    save_chapter_document(&app, &project_id, &user_id, input)
}

#[tauri::command]
fn add_chapter(
    app: AppHandle,
    project_id: String,
    user_id: String,
    title: String,
) -> Result<ProjectDocument, String> {
    let connection = open_database(&app)?;
    let project = project_from_row(&connection, project_id.trim(), user_id.trim())?;
    let document = document_from_project(&project)?;
    let number = document
        .chapters
        .iter()
        .map(|chapter| chapter.number)
        .max()
        .unwrap_or(0)
        + 1;
    save_chapter_document(
        &app,
        &project_id,
        &user_id,
        ChapterInput {
            id: format!("chapter_{}", Uuid::new_v4().simple()),
            number,
            title: if title.trim().is_empty() {
                format!("第 {} 章", number)
            } else {
                title.trim().to_string()
            },
            goal: String::new(),
            summary: String::new(),
            content: String::new(),
        },
    )
}

#[tauri::command]
fn delete_chapter(
    app: AppHandle,
    project_id: String,
    user_id: String,
    chapter_id: String,
) -> Result<ProjectDocument, String> {
    delete_chapter_document(&app, &project_id, &user_id, &chapter_id)
}

#[tauri::command]
fn create_project(
    app: AppHandle,
    input: ProjectInput,
    user_id: String,
) -> Result<LocalProject, String> {
    let chapters = if input.chapters.is_empty() {
        vec![json!({ "number": 1, "title": "第一章", "content": "" })]
    } else {
        input.chapters.clone()
    };
    let source = json!({
      "title": input.title.clone(),
      "genre": input.genre.clone(),
      "style": input.style.clone(),
      "premise": input.premise.clone(),
      "seedContent": input.seed_content.clone(),
      "volumeCount": input.volume_count.clone(),
      "chaptersPerVolume": input.chapters_per_volume.clone(),
      "targetWords": input.target_words.clone(),
      "outline": input.outline.clone(),
      "memory": input.memory.clone(),
      "memoryHistory": input.memory_history.clone(),
      "chapters": chapters,
      "skills": input.skills.clone(),
      "chatMessages": input.chat_messages.clone()
    });
    create_project_from_source(&app, input, &user_id, &source)
}

#[tauri::command]
fn import_project_backup(
    app: AppHandle,
    path: String,
    user_id: String,
) -> Result<LocalProject, String> {
    let content = fs::read_to_string(path.trim()).map_err(io_error)?;
    let raw: Value =
        serde_json::from_str(&content).map_err(|_| "备份文件不是有效的 JSON。".to_string())?;
    let source = source_project(&raw);
    if !source.is_object() {
        return Err("备份文件格式不正确。".into());
    }
    let title = string_value(source, "title");
    if title.is_empty() {
        return Err("备份文件中没有小说名称。".into());
    }
    create_project_from_source(
        &app,
        ProjectInput {
            title,
            genre: loose_string_value(source, "genre"),
            style: loose_string_value(source, "style"),
            premise: loose_string_value(source, "premise"),
            seed_content: loose_string_value(source, "seedContent"),
            volume_count: loose_string_value(source, "volumeCount"),
            chapters_per_volume: loose_string_value(source, "chaptersPerVolume"),
            target_words: loose_string_value(source, "targetWords"),
            outline: source.get("outline").cloned().unwrap_or(Value::Null),
            memory: source.get("memory").cloned().unwrap_or(Value::Null),
            memory_history: source
                .get("memoryHistory")
                .or_else(|| source.get("memory_history"))
                .cloned()
                .unwrap_or(Value::Null),
            chapters: imported_chapters(source),
            skills: source
                .get("skills")
                .cloned()
                .unwrap_or_else(default_project_skills),
            chat_messages: source
                .get("chatMessages")
                .cloned()
                .unwrap_or_else(|| json!([])),
        },
        &user_id,
        source,
    )
}

#[tauri::command]
fn delete_project(app: AppHandle, project_id: String, user_id: String) -> Result<(), String> {
    let connection = open_database(&app)?;
    let project = project_from_row(&connection, project_id.trim(), &user_id)?;
    let project_path = PathBuf::from(&project.path);
    if project_path.exists() {
        let project_path = fs::canonicalize(&project_path).map_err(io_error)?;
        if !project_path.is_dir() {
            return Err("作品路径不是目录，未删除任何文件。".into());
        }
        let parent = project_path.parent().ok_or("无法定位作品所在目录，未删除任何文件。")?;
        let trash = parent.join(".wenling-trash");
        fs::create_dir_all(&trash).map_err(io_error)?;
        let folder_name = project_path.file_name().ok_or("无法定位作品所在目录，未删除任何文件。")?;
        let target = trash.join(format!(
            "{}-{}",
            Utc::now().format("%Y%m%d%H%M%S"),
            folder_name.to_string_lossy()
        ));
        fs::rename(&project_path, target).map_err(io_error)?;
    }
    connection
        .execute(
            "DELETE FROM projects WHERE id = ? AND user_id = ?",
            params![project.id, user_id],
        )
        .map_err(io_error)?;
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            get_api_settings,
            save_api_settings,
            reveal_api_key,
            test_api_connection,
            generate_local_text,
            generate_local_text_stream,
            save_local_text_file,
            load_workspace,
            set_workspace,
            load_generation_jobs,
            save_generation_jobs,
            load_project,
            save_project_details,
            save_chapter,
            add_chapter,
            delete_chapter,
            create_project,
            import_project_backup,
            delete_project
        ])
        .run(tauri::generate_context!())
        .expect("error while running Wenling AI desktop application");
}
