---
title: "用 Agent Skills 让 Agent 胜任真实世界的工作"
originalTitle: "Equipping agents for the real world with Agent Skills"
date: 2025-10-16
originalUrl: https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills
author: Barry Zhang, Keith Lazuka, Mahesh Murag
source: Anthropic
lang: zh
tags: ["Agent Skills", "Agent", "上下文工程"]
---

- 2025 年 12 月 18 日

  ### 更新

  我们已将 Agent Skills 发布为一项开放标准，以实现跨平台可移植性。

  [查看更多](https://agentskills.io/)

---

随着模型能力不断提升，我们现在已经能够构建可与完整计算环境交互的通用 Agent。例如，[Claude Code](https://claude.com/product/claude-code) 可以借助本地代码执行和文件系统，完成跨领域的复杂任务。但随着这些 Agent 变得越来越强大，我们需要更具可组合性、可扩展性和可移植性的方式，为它们配备领域专业知识。

这促使我们创建了 [**Agent Skills**](https://www.anthropic.com/news/skills)：由指令、脚本和资源组成的有组织的文件夹，Agent 可以发现并动态加载它们，从而在特定任务上表现得更好。Skills 将你的专业知识打包成可供 Claude 使用的可组合资源，以此扩展 Claude 的能力，把通用 Agent 转变为契合你需求的专用 Agent。

为 Agent 构建一个 skill，就像为新员工编写一份入职指南。现在，任何人都可以捕获并分享自己的程序性知识，用可组合的能力让自己的 Agent 专业化，而不必为每个用例构建零散的、定制设计的 Agent。在本文中，我们将解释 Skills 是什么、展示它们如何工作，并分享构建你自己的 Skills 的最佳实践。

![要激活 skills，你只需编写一个 SKILL.md 文件，为你的 Agent 提供自定义指导。](https://assets.claude.com/d8fc1b7c5e60a82895f26bdd2ead5dc2f19fac50.jpg?w=2560&q=70&fm=webp&fit=max)

skill 是一个包含 SKILL.md 文件的目录，而该文件中包含由指令、脚本和资源组成的有组织的文件夹，可为 Agent 提供额外的能力。

## skill 的构成

为了看看 Skills 的实际效果，让我们来看一个真实的例子：支撑 [Claude 最近推出的文档编辑能力](https://www.anthropic.com/news/create-files)的 skills 之一。Claude 已经很擅长理解 PDF，但在直接操作 PDF（例如填写表单）方面能力有限。这个 [PDF skill](https://github.com/anthropics/skills/tree/main/document-skills/pdf) 让我们能够赋予 Claude 这些新能力。

最简单地说，skill 是一个包含 `SKILL.md file` 的目录。该文件必须以 YAML frontmatter 开头，其中包含一些必需的元数据：`name` 和 `description`。在启动时，Agent 会把每个已安装 skill 的 `name` 和 `description` 预先加载到其系统提示中。

这些元数据是*渐进式披露*的**第一层**：它提供刚好足够的信息，让 Claude 知道每个 skill 应在何时使用，而无需把全部内容都加载到上下文中。该文件的实际正文是细节的**第二层**。如果 Claude 认为某个 skill 与当前任务相关，它就会通过把完整的 `SKILL.md` 读入上下文来加载该 skill。

![SKILL.md 文件的构成，包括相关元数据：name、description，以及与该 skill 应执行的具体操作相关的上下文。](https://assets.claude.com/10eadeae20d054c871c511c1b8529ad6d04860da.jpg?w=2560&q=70&fm=webp&fit=max)

SKILL.md 文件必须以 YAML Frontmatter 开头，其中包含文件名和描述，这些内容会在启动时加载到其系统提示中。

随着 skills 变得越来越复杂，它们包含的上下文可能多到无法放入单个 `SKILL.md`，或者其中的上下文只在特定场景下才相关。在这些情况下，skills 可以在 skill 目录中捆绑额外的文件，并在 `SKILL.md` 中按名称引用它们。这些额外的链接文件是细节的**第三层**（及更深层），Claude 可以选择只在需要时才去浏览和发现它们。

在下面展示的 PDF skill 中，`SKILL.md` 引用了另外两个文件（`reference.md` 和 `forms.md`），skill 作者选择将它们与核心的 `SKILL.md` 捆绑在一起。通过把填写表单的说明移到一个单独的文件（`forms.md`）中，skill 作者能够保持 skill 核心的精简，并相信 Claude 只会在填写表单时才去读取 `forms.md`。

![如何将额外内容捆绑到 SKILL.md 文件中。](https://assets.claude.com/af7cdbe16981bba4bb0c3747df15ab1ccf0c4dab.jpg?w=2560&q=70&fm=webp&fit=max)

你可以通过额外的文件把更多上下文纳入你的 skill，之后 Claude 可以根据系统提示来触发这些内容。

渐进式披露是让 Agent Skills 具备灵活性和可扩展性的核心设计原则。就像一本组织良好的手册，先是目录，然后是具体章节，最后是详细的附录，skills 让 Claude 只在需要时才加载信息：

![这张图展示了 Skills 中上下文的渐进式披露方式。](https://assets.claude.com/bfd8dd295b841601ea21a352b6e7218e232f341c.jpg?w=2560&q=70&fm=webp&fit=max)

拥有文件系统和代码执行工具的 Agent，在处理某个特定任务时，不需要把整个 skill 都读入其上下文窗口。这意味着可以捆绑到一个 skill 中的上下文量实际上是没有上限的。

### Skills 与上下文窗口

下图展示了当某个 skill 被用户消息触发时，上下文窗口如何变化。

![这张图展示了 skills 如何在你的上下文窗口中被触发。](https://assets.claude.com/828ab412ad0e017ea440071b8f2c9324765dcd9c.jpg?w=2560&q=70&fm=webp&fit=max)

Skills 通过你的系统提示在上下文窗口中被触发。

图中所示的操作顺序：

1. 开始时，上下文窗口中有核心系统提示、每个已安装 skill 的元数据，以及用户的初始消息；
2. Claude 通过调用 Bash 工具读取 `pdf/SKILL.md` 的内容来触发 PDF skill；
3. Claude 选择读取与该 skill 捆绑在一起的 `forms.md` 文件；
4. 最后，在加载了 PDF skill 中的相关说明之后，Claude 继续执行用户的任务。

### Skills 与代码执行

Skills 还可以包含代码，供 Claude 根据自己的判断作为工具来执行。

大语言模型擅长许多任务，但某些操作更适合用传统的代码执行来完成。例如，通过生成 token 来对列表排序，要比直接运行一个排序算法昂贵得多。除了效率方面的考虑，许多应用还需要只有代码才能提供的确定性可靠性。

在我们的例子中，PDF skill 包含一个预先写好的 Python 脚本，用于读取 PDF 并提取所有表单字段。Claude 可以运行这个脚本，而无需把脚本或 PDF 加载到上下文中。而且由于代码是确定性的，这个工作流是一致且可重复的。

![这张图展示了如何通过 Skills 执行代码。](https://assets.claude.com/c1c869ca120319486777db6c42794243fc426c8f.jpg?w=2560&q=70&fm=webp&fit=max)

Skills 还可以包含代码，供 Claude 根据任务性质，自行决定是否作为工具来执行。

## 开发与评估 skills

以下是一些有助于你开始编写和测试 skills 的指导原则：

- **从评估开始：**让你的 Agent 执行具有代表性的任务，观察它们在哪些地方遇到困难或需要额外的上下文，从而找出其能力中的具体短板。然后逐步构建 skills 来弥补这些不足。
- **为规模化而组织：**当 `SKILL.md` 文件变得难以管理时，把其中的内容拆分到单独的文件中并加以引用。如果某些上下文相互排斥或很少一起使用，将它们的路径分开可以减少 token 用量。最后，代码既可以充当可执行的工具，也可以充当文档。应当明确 Claude 是应该直接运行脚本，还是把它们作为参考读入上下文。
- **从 Claude 的角度思考：**观察 Claude 在真实场景中如何使用你的 skill，并根据观察结果进行迭代：留意意外的执行轨迹，或对某些上下文的过度依赖。要特别关注你的 skill 的 `name` 和 `description`。Claude 在决定是否针对当前任务触发该 skill 时，会使用这些信息。
- **与 Claude 一起迭代：**当你和 Claude 一起处理某项任务时，可以请 Claude 把它成功的方法和常见错误整理成 skill 中可复用的上下文和代码。如果它在使用某个 skill 完成任务时偏离了方向，可以请它自我反思哪里出了问题。这个过程能帮助你发现 Claude 真正需要哪些上下文，而不是试图事先去预判。

### 使用 Skills 时的安全注意事项

Skills 通过指令和代码为 Claude 提供新的能力。这让它们非常强大，但也意味着恶意的 skills 可能在使用它们的环境中引入漏洞，或引导 Claude 窃取数据并采取非预期的操作。

我们建议只从可信来源安装 skills。当从可信度较低的来源安装 skill 时，请在使用前对其进行彻底审查。首先阅读 skill 中捆绑的文件内容，了解它的作用，尤其要注意代码依赖项以及图片或脚本等捆绑资源。同样，也要注意 skill 中指示 Claude 连接到可能不可信的外部网络来源的指令或代码。

## Skills 的未来

Agent Skills 目前已在 [Claude.ai](http://claude.ai)、Claude Code、Claude Agent SDK 和 Claude Developer Platform 上得到[支持](https://www.anthropic.com/news/skills)。

在接下来的几周里，我们将继续添加功能，支持创建、编辑、发现、分享和使用 Skills 的完整生命周期。我们尤其期待 Skills 能够帮助组织和个人与 Claude 分享他们的上下文和工作流。我们还将探索 Skills 如何通过教会 Agent 涉及外部工具和软件的更复杂工作流，来补充 [Model Context Protocol](https://modelcontextprotocol.io/)（MCP）服务器。

展望更长远的未来，我们希望让 Agent 能够自主创建、编辑和评估 Skills，让它们把自己的行为模式固化为可复用的能力。

Skills 是一个简单的概念，其格式也相应地简单。这种简单性让组织、开发者和最终用户更容易构建定制化的 Agent，并赋予它们新的能力。

我们很期待看到人们用 Skills 构建出什么。立即开始吧，查看我们的 Skills [文档](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview)和 [cookbook](https://github.com/anthropics/claude-cookbooks/tree/main/skills)。

## 致谢

作者：Barry Zhang、Keith Lazuka 和 Mahesh Murag，他们都非常喜欢文件夹。特别感谢 Anthropic 内部许多其他倡导、支持和构建 Skills 的同事。
