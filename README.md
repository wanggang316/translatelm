# translatelm

基于 Astro 的静态 blog 站点, 内容为 AI 领域优秀文章翻译，基于 [article-translate](https://github.com/wanggang316/skills/tree/main/article-translate)  Skill 的生成中文翻译结果。


## article-translate

[article-translate](https://github.com/wanggang316/skills/tree/main/article-translate) 是一个翻译的 Skill，

### 安装

只需要对你的 Agent 说:

```
帮我安装 https://github.com/wanggang316/skills.git 下的 article-translate 这个 Skill
```

### 使用

对你的 Agent 说 `翻译 https://xxxxx`, 它会自动调用这个 Skill，开始执行，等待⌛️，他就能遵守原文风格与结构完整翻译，生成一份 Markdown 文件存储到本地。

## 本地开发

```sh
npm install
npm run dev
```

## 发布到 GitHub Pages

1. 将仓库推送到 GitHub。
2. 在 GitHub 仓库中打开 `Settings > Pages`。
3. 在 `Build and deployment` 下将 `Source` 设为 `GitHub Actions`。
4. 推送到 `main` 分支，或在 `Actions` 页面手动运行 `Deploy to GitHub Pages`。

工作流文件位于 `.github/workflows/deploy.yml`，会自动：

- 安装依赖
- 构建 Astro 站点
- 上传 `dist/`
- 部署到 GitHub Pages

## 路径说明

构建时会根据 GitHub 仓库名自动设置 Astro 的 `base`，因此项目页地址会是：

```text
https://<GitHub 用户名>.github.io/<仓库名>/
```

本地开发仍然使用根路径 `/`，不需要额外切换配置。

## 系列 / 专题

一组需要按阅读顺序呈现的译文，可以收成一个系列。首页只显示一张系列卡片，点击后进入 `/series/<slug>/`。系列内每篇文章仍使用原来的 `/translations/<id>/` 地址。

### 系列定义

在 `src/content/series/<slug>.md` 新建系列文件。`<slug>` 会成为系列页路径，例如 `src/content/series/anthropic-ai-agents.md` 对应 `/series/anthropic-ai-agents/`。

```md
---
title: "系列标题"
description: "首页卡片和系列页使用的简介。"
date: 2026-12-19
originalTitle: "Optional English title"
source: Anthropic
sourceUrl: https://www.anthropic.com/engineering
sourceNote: "可选的来源说明，显示在系列页。"
recommended:
  - 20260401-102420-202-harness-design-for-long-running-application-development
tags: ["Agent"]
sections:
  - id: patterns
    title: Patterns
    articles:
      - 文章文件名去掉 .md
      - 另一篇文章的 id
  - title: Tools
    articles:
      - ...
---

可选的系列概述，会渲染在系列页标题下方。
```

`sections[].articles` 里填写的是 `src/content/translations/` 中的条目 id，也就是 Markdown 文件名去掉 `.md`。已经存在的译文不用改 frontmatter，只要把现有 id 写进系列文件即可。同一篇文章只能属于一个系列；引用了不存在的 id 时，构建会失败。

### 译文文件

系列文章继续放在 `src/content/translations/`，frontmatter 与普通译文相同：

```md
---
title: "中文标题"
originalTitle: "Original title"
date: 2026-04-01
originalUrl: https://example.com/article
author: Optional Author
source: Optional Source
tags: ["Agent"]
---
```

把新译文加入系列时：先保存译文文件，再把它的 id 追加到对应系列的 `sections[].articles` 中。
