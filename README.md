# 文灵 AI 开源桌面版

文灵 AI 是一个 Windows 本地小说创作工作台。开源版不需要注册、登录、会员或远程账号服务，安装后直接选择作品目录即可开始使用。

## 特点

- 小说、大纲、章节、记忆库和生成队列保存在本机。
- 用户在“API 设置”中填写自己的 OpenAI 兼容模型地址、模型名称和 API Key。
- 不连接文灵账号服务，不上传作品正文。
- 支持导入和导出完整作品备份。

## 开发环境

- Windows 10/11
- Node.js 18+
- pnpm 9+
- Rust stable 和 Tauri 2 工具链

```powershell
pnpm install
pnpm desktop:dev
```

## 构建安装包

```powershell
pnpm desktop:build:official
```

构建结果位于 `src-tauri/target/release/bundle/nsis/`。`desktop:build` 是同一条 Tauri 构建命令的简写：

```powershell
pnpm desktop:build
```

## 数据位置

首次启动时选择一个作品目录。作品目录中会保存项目文件、章节 Markdown、备份和生成队列。API Key 保存在本机应用数据中，不进入作品备份。

## 当前版本

`0.1.24`，开源本地模式。
