---
title: "面向长时运行 Agent 的有效 Harness"
originalTitle: "Effective harnesses for long-running agents"
date: 2025-11-26
originalUrl: https://www.anthropic.com/research/effective-harnesses-for-long-running-agents
author: Justin Young
source: Anthropic
lang: zh
tags: ["Agent", "Harness", "上下文工程"]
---

随着 AI Agent 变得越来越强大，开发者越来越多地要求它们承担需要数小时甚至数天才能完成的复杂任务。然而，如何让 Agent 在多个上下文窗口之间持续取得稳定进展，仍然是一个尚未解决的问题。

长时运行 Agent 的核心挑战在于，它们必须在一个个离散的会话中工作，而每个新会话开始时都不记得之前发生过什么。想象一个由轮班工程师负责的软件项目，每位新来的工程师对上一班发生的事情都毫无记忆。由于上下文窗口是有限的，而大多数复杂项目又无法在单个窗口内完成，Agent 需要一种方式来弥合编码会话之间的间隔。

我们开发了一套双重解决方案，使 [Claude Agent SDK](https://platform.claude.com/docs/en/agent-sdk/overview) 能够在多个上下文窗口之间有效工作：一个**初始化 Agent**（initializer agent），在首次运行时设置好环境；以及一个**编码 Agent**（coding agent），负责在每个会话中取得增量进展，同时为下一个会话留下清晰的产物。你可以在配套的 [quickstart](https://github.com/anthropics/claude-quickstarts/tree/main/autonomous-coding) 中找到代码示例。

## 长时运行 Agent 的问题

Claude Agent SDK 是一个强大的通用 Agent Harness，擅长编码，也擅长其他需要模型使用工具来收集上下文、规划和执行的任务。它具备上下文管理能力，例如压缩（compaction），使 Agent 能够在不耗尽上下文窗口的情况下持续处理任务。理论上，在这种设置下，Agent 应该能够在任意长的时间内持续做有用的工作。

然而，仅靠压缩是不够的。即使是像 Opus 4.5 这样的前沿编码模型，在 Claude Agent SDK 上跨多个上下文窗口循环运行，如果只给它一个高层次的提示，比如“构建一个 [claude.ai](http://claude.ai) 的克隆版”，在开箱即用的情况下也无法构建出生产质量的 Web 应用。

Claude 的失败表现为两种模式。第一，Agent 倾向于一次尝试做太多事情——本质上是试图一次性完成整个应用。这常常导致模型在实现过程中耗尽上下文，使得下一个会话开始时面对的是一个实现了一半且没有文档记录的功能。于是 Agent 不得不猜测之前发生了什么，并花费大量时间试图让基础应用重新运转起来。即使使用了压缩，这种情况也会发生，因为压缩并不总能把完全清晰的指令传递给下一个 Agent。

第二种失败模式通常出现在项目的后期。在一些功能已经构建完成之后，后来的某个 Agent 实例四处查看，看到已经取得了一些进展，就宣布任务已经完成。

由此，这个问题可以分解为两个部分。首先，我们需要搭建一个初始环境，为给定提示所要求的*所有*功能奠定基础，从而让 Agent 能够一步一步、一个功能一个功能地推进工作。其次，我们应该提示每个 Agent 朝着目标取得增量进展，同时在会话结束时让环境保持干净的状态。这里所说的“干净状态”，指的是适合合并到主分支的那种代码：没有重大 bug，代码井然有序且有良好的文档，总体而言，开发者可以轻松开始开发一个新功能，而不必先清理一堆与之无关的烂摊子。

在内部实验中，我们用一个由两部分组成的方案解决了这些问题：

1. 初始化 Agent：第一个 Agent 会话使用一个专门的提示，要求模型搭建初始环境：一个 `init.sh` 脚本、一个用于记录 Agent 已完成工作的 claude-progress.txt 文件，以及一个显示添加了哪些文件的初始 git commit。
2. 编码 Agent：之后的每个会话都要求模型取得增量进展，然后留下结构化的更新。[1](#footnote-1)

这里的关键洞见是找到一种方法，让 Agent 在以全新的上下文窗口开始工作时，能够快速了解工作的状态，而这是通过 claude-progress.txt 文件加上 git 历史来实现的。这些做法的灵感来自于了解高效的软件工程师每天都在做什么。

## 环境管理

在更新后的 [Claude 4 提示指南](https://docs.claude.com/en/docs/build-with-claude/prompt-engineering/claude-4-best-practices#multi-context-window-workflows)中，我们分享了一些多上下文窗口工作流的最佳实践，其中包括一种 Harness 结构，它“为第一个上下文窗口使用不同的提示”。这个“不同的提示”要求初始化 Agent 为环境设置好未来的编码 Agent 有效工作所需的全部上下文。在这里，我们将深入探讨这种环境的一些关键组成部分。

### 功能列表

为了解决 Agent 一次性完成整个应用或过早认为项目已经完成的问题，我们提示初始化 Agent 编写一个全面的功能需求文件，对用户的初始提示进行扩展。在 [claude.ai](http://claude.ai) 克隆版的例子中，这意味着超过 200 个功能，例如“用户可以打开一个新聊天、输入查询、按回车，并看到 AI 的回复”。这些功能最初都被标记为“未通过”（failing），这样之后的编码 Agent 就能清楚地知道完整功能应该是什么样子。

```
{
    "category": "functional",
    "description": "New chat button creates a fresh conversation",
    "steps": [
      "Navigate to main interface",
      "Click the 'New Chat' button",
      "Verify a new conversation is created",
      "Check that chat area shows welcome state",
      "Verify conversation appears in sidebar"
    ],
    "passes": false
  }
```

我们提示编码 Agent 只能通过更改 passes 字段的状态来编辑这个文件，并使用措辞强烈的指令，例如“删除或编辑测试是不可接受的，因为这可能导致功能缺失或出现 bug。”经过一番实验，我们最终决定为此使用 JSON，因为与 Markdown 文件相比，模型不当修改或覆盖 JSON 文件的可能性更小。

### 增量进展

有了这些初始环境脚手架之后，下一轮迭代中的编码 Agent 被要求每次只处理一个功能。这种增量式的方法被证明对于解决 Agent 一次做太多事情的倾向至关重要。

即使是增量式地工作，模型在做出代码更改后让环境保持干净状态仍然至关重要。在我们的实验中，我们发现引出这种行为的最佳方式，是要求模型用描述性的 commit 信息将进度提交到 git，并在进度文件中写下进度摘要。这使得模型能够利用 git 回滚糟糕的代码更改，并恢复代码库的可用状态。

这些方法还提高了效率，因为它们消除了 Agent 猜测之前发生了什么、并花时间试图让基础应用重新运转起来的需要。

### 测试

我们观察到的最后一个主要失败模式，是 Claude 倾向于在没有进行适当测试的情况下就把某个功能标记为完成。在没有明确提示的情况下，Claude 倾向于做出代码更改，甚至会用单元测试或针对开发服务器的 `curl` 命令进行测试，但却未能认识到该功能在端到端上并不能正常工作。

在构建 Web 应用的场景中，一旦明确提示 Claude 使用浏览器自动化工具，并像人类用户那样完成所有测试，它在端到端验证功能方面大多表现良好。

![Claude 在测试 claude.ai 克隆版时通过 Puppeteer MCP 服务器截取的屏幕截图。](https://assets.claude.com/f94c2257964fb2d623f1e81f874977ebfc0986bc.gif)

Claude 在测试 claude.ai 克隆版时通过 Puppeteer MCP 服务器截取的屏幕截图。

为 Claude 提供这类测试工具显著提升了性能，因为 Agent 能够发现并修复那些仅凭代码本身并不明显的 bug。

仍有一些问题存在，例如 Claude 的视觉能力以及浏览器自动化工具的局限性，使得识别每一种 bug 变得困难。例如，Claude 无法通过 Puppeteer MCP 看到浏览器原生的 alert 弹窗，因此依赖这些弹窗的功能往往更容易出 bug。

## 快速进入状态

在上述所有措施就绪之后，每个编码 Agent 都会被提示执行一系列步骤来摸清状况，其中有些步骤相当基础，但仍然很有帮助：

1. *运行 `pwd` 查看你所在的工作目录。你只能编辑这个目录中的文件。*
2. *阅读 git 日志和进度文件，了解最近完成了哪些工作。*
3. *阅读功能列表文件，选择优先级最高且尚未完成的功能来处理。*

这种方法在每个会话中都能为 Claude 节省一些 token，因为它不必自己摸索如何测试代码。另外，让初始化 Agent 编写一个可以启动开发服务器的 init.sh 脚本，然后在实现新功能之前运行一次基本的端到端测试，也会有所帮助。

在 claude.ai 克隆版的例子中，这意味着 Agent 总是先启动本地开发服务器，并使用 Puppeteer MCP 新建一个聊天、发送一条消息并接收回复。这确保了 Claude 能够快速发现应用是否被留在了损坏的状态，并立即修复任何已有的 bug。如果 Agent 直接开始实现新功能，很可能会让问题变得更糟。

基于以上所有安排，一个典型的会话会从如下的助手消息开始：

```
[Assistant] I'll start by getting my bearings and understanding the current state of the project.
[Tool Use] <bash - pwd>
[Tool Use] <read - claude-progress.txt>
[Tool Use] <read - feature_list.json>
[Assistant] Let me check the git log to see recent work.
[Tool Use] <bash - git log --oneline -20>
[Assistant] Now let me check if there's an init.sh script to restart the servers.
<Starts the development server>
[Assistant] Excellent! Now let me navigate to the application and verify that some fundamental features are still working.
<Tests basic functionality>
[Assistant] Based on my verification testing, I can see that the fundamental functionality is working well. The core chat features, theme switching, conversation loading, and error handling are all functioning correctly. Now let me review the tests.json file more comprehensively to understand what needs to be implemented next.
<Starts work on a new feature>
```

## Agent 的失败模式与解决方案

| **问题** | **初始化 Agent 的行为** | **编码 Agent 的行为** |
| --- | --- | --- |
| Claude 过早地宣布整个项目已经完成。 | 建立一个功能列表文件：根据输入的规格说明，建立一个结构化的 JSON 文件，其中列出端到端的功能描述。 | 在会话开始时阅读功能列表文件。选择单个功能开始处理。 |
| Claude 使环境处于存在 bug 或进度未记录的状态。 | 写入一个初始 git 仓库和进度记录文件。 | 会话开始时阅读进度记录文件和 git commit 日志，并对开发服务器运行基本测试，以发现任何未记录的 bug。会话结束时写入一个 git commit 和进度更新。 |
| Claude 过早地将功能标记为完成。 | 建立一个功能列表文件。 | 自行验证所有功能。只有在仔细测试之后，才将功能标记为“通过”（passing）。 |
| Claude 不得不花时间弄清楚如何运行应用。 | 编写一个可以启动开发服务器的 `init.sh` 脚本。 | 会话开始时阅读 `init.sh`。 |

总结长时运行 AI Agent 中四种常见的失败模式及其解决方案。

## 未来工作

这项研究展示了长时运行 Agent Harness 中的一组可能的解决方案，使模型能够在多个上下文窗口之间取得增量进展。然而，仍有一些开放性问题。

最值得注意的是，目前仍不清楚是单个通用编码 Agent 在各种场景下表现最佳，还是通过多 Agent 架构能够获得更好的性能。看起来有理由认为，像测试 Agent、质量保证 Agent 或代码清理 Agent 这样的专用 Agent，能够在软件开发生命周期的各个子任务上做得更好。

此外，这个演示是针对全栈 Web 应用开发优化的。未来的一个方向是将这些发现推广到其他领域。这些经验中的一部分或全部，很可能可以应用于其他领域所需的长时运行 Agent 任务，例如科学研究或金融建模。

## 致谢

作者：Justin Young。特别感谢 David Hershey、Prithvi Rajasakeran、Jeremy Hadfield、Naia Bouscal、Michael Tingley、Jesse Mu、Jake Eaton、Marius Buleandara、Maggie Vo、Pedram Navid、Nadine Yasser 和 Alex Notov 所做的贡献。

这项工作凝聚了 Anthropic 多个团队的共同努力，正是他们让 Claude 能够安全地完成长周期的自主软件工程，尤其是 code RL 团队和 Claude Code 团队。有意做出贡献的候选人欢迎访问 anthropic.com/careers 申请。

## 脚注

1. <a id="footnote-1"></a>我们在这里把它们称为不同的 Agent，仅仅是因为它们的初始用户提示不同。除此之外，系统提示、工具集和整体 Agent Harness 都是相同的。
