---
title: "为 Agent 编写高效的工具——与 Agent 一起"
originalTitle: "Writing effective tools for agents — with agents"
date: 2025-09-11
originalUrl: https://www.anthropic.com/research/writing-tools-for-agents
author: Ken A
source: Anthropic
lang: zh
tags: ["工具设计", "MCP", "Agent 评估"]
---

# 为 Agent 编写高效的工具——与 Agent 一起

[Model Context Protocol（MCP）](https://modelcontextprotocol.io/docs/getting-started/intro) 可以让 LLM Agent 获得多达数百个工具，用于解决现实世界的任务。但我们如何让这些工具发挥最大效用呢？

在本文中，我们介绍在多种智能体 AI 系统中提升性能最有效的技术<sup>1</sup>。

我们首先介绍你可以如何：

- 构建并测试工具原型
- 与 Agent 一起创建并运行对工具的全面评估
- 与 Claude Code 等 Agent 协作，自动提升工具的性能

最后，我们总结在这一过程中发现的编写高质量工具的关键原则：

- 选择应该实现（以及不应该实现）的工具
- 通过命名空间为工具划定清晰的功能边界
- 从工具向 Agent 返回有意义的上下文
- 优化工具响应的 Token 效率
- 对工具描述和规格进行 Prompt 工程

![一张示意图，展示工程师如何使用 Claude Code 评估智能体工具的效果。](https://assets.claude.com/50174ea4fc501866625b411b73d490f84059560c.png?w=2560&q=70&fm=webp&fit=max)

*构建评估让你能够系统地衡量工具的性能。你可以使用 Claude Code 针对这个评估自动优化你的工具。*

## 什么是工具？

在计算中，确定性系统在输入相同时每次都会产生相同的输出，而*非确定性*系统——例如 Agent——即使起始条件相同，也可能生成不同的响应。

传统上，我们编写软件时，是在确定性系统之间建立契约。例如，像 `getWeather(“NYC”)` 这样的函数调用，每次被调用时都会以完全相同的方式获取纽约市的天气。

工具是一种新型软件，它体现的是确定性系统与非确定性 Agent 之间的契约。当用户问"我今天需要带伞吗？"时，Agent 可能会调用天气工具，也可能根据常识回答，甚至可能先问一个关于位置的澄清问题。偶尔，Agent 还可能产生幻觉，甚至无法理解如何使用某个工具。

这意味着，在为 Agent 编写软件时，我们需要从根本上重新思考自己的方法：不应像为其他开发者或系统编写函数和 API 那样编写工具和 [MCP 服务器](https://modelcontextprotocol.io/)，而是需要为 Agent 来设计它们。

我们的目标是扩大 Agent 能够有效解决问题的范围，让它们借助工具，通过多种成功策略来解决各种各样的任务。幸运的是，根据我们的经验，对 Agent 来说最"顺手"的工具，往往对人类来说也出奇地直观易懂。

## 如何编写工具

在本节中，我们介绍如何与 Agent 协作，编写并改进你提供给它们的工具。首先快速搭建工具原型，并在本地进行测试。接下来，运行全面的评估，以衡量后续改动的效果。与 Agent 并肩工作，你可以反复评估和改进工具，直到你的 Agent 在现实任务上取得出色表现。

### 构建原型

如果不亲自动手，很难预判 Agent 会觉得哪些工具顺手、哪些不顺手。先快速搭建一个工具原型。如果你使用 [Claude Code](https://www.anthropic.com/claude-code) 来编写工具（甚至可能一次生成），为 Claude 提供工具所依赖的软件库、API 或 SDK（可能包括 [MCP SDK](https://modelcontextprotocol.io/docs/sdk)）的文档会很有帮助。对 LLM 友好的文档通常以扁平的 `llms.txt` 文件形式出现在官方文档站点上（这里是我们 [API 的 llms.txt](https://docs.anthropic.com/llms.txt)）。

把工具封装成[本地 MCP 服务器](https://modelcontextprotocol.io/docs/develop/connect-local-servers)或 [Desktop 扩展](https://www.anthropic.com/engineering/desktop-extensions)（DXT），就可以在 Claude Code 或 Claude 桌面应用中连接并测试你的工具。

要把本地 MCP 服务器连接到 Claude Code，运行 `claude mcp add <name> <command> [args...]`。

要把本地 MCP 服务器或 DXT 连接到 Claude 桌面应用，分别前往 `Settings > Developer` 或 `Settings > Extensions`。

工具也可以直接传入 [Anthropic API](https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/overview) 调用中，进行程序化测试。

亲自测试这些工具，找出任何粗糙之处。收集用户反馈，以便对你期望工具支持的用例和 Prompt 建立直觉。

### 运行评估

接下来，你需要通过运行评估来衡量 Claude 使用你的工具的效果如何。首先，基于真实世界的用途生成大量评估任务。我们建议与 Agent 协作，帮助分析你的结果并确定如何改进工具。你可以在我们的[工具评估 cookbook](https://platform.claude.com/cookbook/tool-evaluation-tool-evaluation) 中看到这一过程的完整流程。

![这张图衡量了人工编写与 Claude 优化的 Slack MCP 服务器在测试集上的准确率。](https://assets.claude.com/3a39cc76d1215b134f7e9784c56d8513dd47ee21.png?w=2560&q=70&fm=webp&fit=max)

*我们内部 Slack 工具在留出测试集上的表现*

#### 生成评估任务

有了早期原型，Claude Code 可以快速探索你的工具，并创建几十对 Prompt 和响应。Prompt 应受到真实用途的启发，并基于真实的数据源和服务（例如内部知识库和微服务）。我们建议避免使用过于简单或肤浅的"沙箱"环境，因为它们无法以足够的复杂度对你的工具进行压力测试。好的评估任务可能需要多次工具调用——甚至可能多达几十次。

以下是一些好的任务示例：

- 安排下周与 Jane 的会议，讨论我们最新的 Acme Corp 项目。附上我们上次项目规划会议的笔记，并预订一间会议室。
- 客户 ID 9182 反映，他们一次购买尝试被扣款了三次。找出所有相关的日志条目，并确定是否有其他客户受到同一问题的影响。
- 客户 Sarah Chen 刚刚提交了取消请求。准备一份挽留方案。确定：(1) 他们为什么要离开，(2) 哪种挽留方案最有吸引力，以及 (3) 在提出方案之前我们应该了解哪些风险因素。

以下是一些较弱的任务：

- 安排下周与 jane@acme.corp 的会议。
- 在支付日志中搜索 `purchase_complete` 和 `customer_id=9182`。
- 查找客户 ID 45892 的取消请求。

每个评估 Prompt 都应配有一个可验证的响应或结果。你的验证器可以简单到只是对标准答案与采样响应进行精确字符串比较，也可以复杂到请 Claude 来评判响应。避免使用过于严格的验证器，它们会因为格式、标点或合理的替代表述等无关差异而拒绝正确的响应。

对于每一对 Prompt 和响应，你还可以选择指定你期望 Agent 在解决该任务时调用的工具，以衡量 Agent 在评估过程中是否成功理解了每个工具的用途。不过，由于正确解决任务的路径可能有多条，尽量避免过度指定或过度拟合某种策略。

#### 运行评估

我们建议通过直接调用 LLM API，以程序化方式运行评估。使用简单的 Agent 循环（用 `while` 循环包裹交替进行的 LLM API 调用和工具调用）：每个评估任务一个循环。每个评估 Agent 应获得一个任务 Prompt 和你的工具。

在评估 Agent 的系统 Prompt 中，我们建议指示 Agent 不仅输出结构化的响应块（用于验证），还输出推理和反馈块。指示 Agent 在工具调用和响应块*之前*输出这些内容，可能会触发思维链（CoT）行为，从而提升 LLM 的有效智能。

如果你使用 Claude 运行评估，可以开启[交错思考](https://docs.anthropic.com/en/docs/build-with-claude/extended-thinking#interleaved-thinking)，获得类似的"开箱即用"功能。这有助于你探究 Agent 为什么调用或不调用某些工具，并找出工具描述和规格中需要改进的具体方面。

除了总体准确率之外，我们还建议收集其他指标，例如单个工具调用和任务的总运行时间、工具调用总数、Token 总消耗量，以及工具错误。跟踪工具调用有助于揭示 Agent 常用的工作流，并提供整合工具的机会。

![这张图衡量了人工编写与 Claude 优化的 Asana MCP 服务器在测试集上的准确率。](https://assets.claude.com/4d7c32b695b79f433893434ea1536c5d1851f5bd.png?w=2560&q=70&fm=webp&fit=max)

*我们内部 Asana 工具在留出测试集上的表现*

#### 分析结果

Agent 是你发现问题和提供反馈的得力伙伴，反馈内容涵盖从相互矛盾的工具描述，到低效的工具实现和令人困惑的工具 Schema 等方方面面。不过请记住，Agent 在反馈和响应中*没有*说出的内容，往往比它们说出的内容更重要。LLM 并不总是[言如其意](https://www.anthropic.com/research/tracing-thoughts-language-model)。

观察你的 Agent 在哪里卡住或感到困惑。通读评估 Agent 的推理和反馈（或 CoT），找出粗糙之处。查看原始记录（包括工具调用和工具响应），捕捉 Agent 的 CoT 中没有明确描述的任何行为。要读懂字里行间的意思；记住，你的评估 Agent 不一定知道正确的答案和策略。

分析你的工具调用指标。大量冗余的工具调用可能表明，有必要对分页或 Token 限制参数进行适当调整；大量因参数无效导致的工具错误可能表明，工具需要更清晰的描述或更好的示例。在推出 Claude 的[网络搜索工具](https://www.anthropic.com/news/web-search)时，我们发现 Claude 会不必要地在工具的 `query` 参数后附加 `2025`，这使搜索结果产生偏差并降低了性能（我们通过改进工具描述，引导 Claude 走上了正确方向）。

### 与 Agent 协作

你甚至可以让 Agent 替你分析结果并改进工具。只需把评估 Agent 的记录拼接起来，粘贴到 Claude Code 中即可。Claude 擅长分析记录，并一次性重构大量工具——例如，确保在做出新改动时，工具的实现和描述保持自洽。

事实上，本文中的大部分建议，都来自我们使用 Claude Code 反复优化内部工具实现的过程。我们的评估是在内部工作空间之上创建的，反映了内部工作流的复杂性，包括真实的项目、文档和消息。

我们依靠留出测试集来确保不会对"训练"评估过拟合。这些测试集表明，即使超出我们通过"专家级"工具实现所达到的水平，我们仍能获得额外的性能提升——无论这些工具是由我们的研究人员手动编写的，还是由 Claude 自己生成的。

在下一节中，我们将分享从这一过程中学到的一些经验。

## 编写高效工具的原则

在本节中，我们把所学经验提炼为编写高效工具的几条指导原则。

### 为 Agent 选择合适的工具

工具越多并不总是带来更好的结果。我们观察到的一个常见错误，是工具仅仅封装了现有的软件功能或 API 端点——而不管这些工具是否适合 Agent。这是因为 Agent 与传统软件拥有不同的"可供性"（affordances）——也就是说，它们感知自己能用这些工具采取哪些行动的方式不同

LLM Agent 的"上下文"是有限的（也就是说，它们一次能处理的信息量有上限），而计算机内存则便宜且充足。以在通讯录中查找联系人为例。传统软件程序可以高效地存储并逐个处理联系人列表，检查完一个再检查下一个。

然而，如果 LLM Agent 使用一个返回所有（ALL）联系人的工具，然后不得不逐个 Token 地读取每一个联系人，它就是在把有限的上下文空间浪费在无关信息上（想象一下在通讯录中查找联系人时，从上到下逐页阅读——也就是暴力搜索）。更好、更自然的方法（对 Agent 和人类都是如此）是先跳到相关的页面（例如按字母顺序找到它）。

我们建议构建少量经过深思熟虑的工具，针对特定的高影响力工作流，并与你的评估任务相匹配，然后在此基础上逐步扩展。在通讯录的例子中，你可以选择实现一个 `search_contacts` 或 `message_contact` 工具，而不是 `list_contacts` 工具。

工具可以整合功能，在底层处理*多个*独立的操作（或 API 调用）。例如，工具可以用相关的元数据丰富工具响应，或者在一次工具调用中处理经常串联执行的多步骤任务。

以下是一些示例：

- 与其实现 `list_users`、`list_events` 和 `create_event` 工具，不如考虑实现一个 `schedule_event` 工具，由它查找可用时间并安排活动。
- 与其实现 `read_logs` 工具，不如考虑实现一个 `search_logs` 工具，只返回相关的日志行及部分上下文。
- 与其实现 `get_customer_by_id`、`list_transactions` 和 `list_notes` 工具，不如实现一个 `get_customer_context` 工具，一次性汇总某个客户所有近期且相关的信息。

确保你构建的每个工具都有清晰、独特的用途。工具应该让 Agent 能够像人类在获得相同底层资源时所做的那样，拆分并解决任务，同时减少原本会被中间输出消耗的上下文。

工具过多或工具之间相互重叠，也可能分散 Agent 的注意力，使它们无法采取高效的策略。仔细、有选择地规划你要构建（或不构建）哪些工具，确实能带来回报。

### 为工具设置命名空间

你的 AI Agent 可能会接触到几十个 MCP 服务器和数百个不同的工具——其中包括其他开发者提供的工具。当工具在功能上重叠或用途模糊时，Agent 可能会搞不清该使用哪一个。

命名空间（把相关工具归到共同的前缀下）有助于在大量工具之间划定边界；MCP 客户端有时默认就会这样做。例如，按服务设置命名空间（如 `asana_search`、`jira_search`）以及按资源设置命名空间（如 `asana_projects_search`、`asana_users_search`），可以帮助 Agent 在合适的时候选择合适的工具。

我们发现，在基于前缀和基于后缀的命名空间之间做选择，会对我们的工具使用评估产生不可忽视的影响。这种影响因 LLM 而异，我们鼓励你根据自己的评估来选择命名方案。

Agent 可能会调用错误的工具、用错误的参数调用正确的工具、调用的工具太少，或者错误地处理工具响应。通过有选择地实现那些名称反映任务自然划分的工具，你可以同时减少加载到 Agent 上下文中的工具和工具描述的数量，并把 Agent 的计算从 Agent 上下文转移回工具调用本身。这降低了 Agent 犯错的整体风险。

### 从工具返回有意义的上下文

同样地，工具实现应确保只向 Agent 返回高信号的信息。它们应优先考虑上下文相关性而非灵活性，并避免使用底层的技术标识符（例如：`uuid`、`256px_image_url`、`mime_type`）。像 `name`、`image_url` 和 `file_type` 这样的字段，更有可能直接影响 Agent 后续的行动和响应。

与晦涩的标识符相比，Agent 处理自然语言名称、术语或标识符的能力往往也要好得多。我们发现，仅仅把任意的字母数字 UUID 转换为语义更明确、更易理解的语言（甚至是从 0 开始编号的 ID 方案），就能显著减少幻觉，从而提升 Claude 在检索任务中的精确度。

在某些情况下，Agent 可能需要灵活地同时使用自然语言输出和技术标识符输出，哪怕只是为了触发后续的工具调用（例如，`search_user(name=’jane’)` → `send_message(id=12345)`）。你可以在工具中暴露一个简单的 `response_format` 枚举参数来同时支持两者，让 Agent 控制工具返回 `“concise”` 还是 `“detailed”` 响应（见下图）。

你可以添加更多格式以获得更大的灵活性，类似于 GraphQL，你可以精确选择想要接收哪些信息。下面是一个用于控制工具响应详细程度的 ResponseFormat 枚举示例：

```
enum ResponseFormat {
   DETAILED = "detailed",
   CONCISE = "concise"
}
```

下面是一个详细工具响应的示例（206 个 Token）：

![这段代码片段展示了一个详细工具响应的示例。](https://assets.claude.com/539db7ca7a096880267718e85cc47b4fe399237b.png?w=2560&q=70&fm=webp&fit=max)

下面是一个简洁工具响应的示例（72 个 Token）：

![这段代码片段展示了一个简洁工具响应的示例。](https://assets.claude.com/d4f649a66482efb5a80cf14ea85e84974ede1c49.png?w=2560&q=70&fm=webp&fit=max)

*Slack 线程和线程回复由唯一的 `thread_ts` 标识，获取线程回复时需要用到它。`thread_ts` 和其他 ID（`channel_id`、`user_id`）可以从 `“detailed”` 工具响应中获取，以便进行需要这些 ID 的后续工具调用。`“concise”` 工具响应只返回线程内容，不包含 ID。在这个例子中，使用 `“concise”` 工具响应只用了约 1/3 的 Token。*

即使是工具响应的结构——例如 XML、JSON 或 Markdown——也可能影响评估表现：不存在万能的解决方案。这是因为 LLM 是通过下一个 Token 预测来训练的，往往在与其训练数据相匹配的格式上表现更好。最优的响应结构会因任务和 Agent 的不同而有很大差异。我们鼓励你根据自己的评估选择最佳的响应结构。

### 优化工具响应的 Token 效率

优化上下文的质量很重要。但优化工具响应返回给 Agent 的上下文*数量*同样重要。

对于任何可能占用大量上下文的工具响应，我们建议实现分页、范围选择、过滤和/或截断的某种组合，并设置合理的默认参数值。对于 Claude Code，我们默认把工具响应限制在 25,000 个 Token。我们预计 Agent 的有效上下文长度会随时间增长，但对上下文高效的工具的需求仍将持续存在。

如果你选择截断响应，一定要用有帮助的说明来引导 Agent。你可以直接鼓励 Agent 采取更节省 Token 的策略，例如在知识检索任务中进行多次小范围、有针对性的搜索，而不是一次宽泛的搜索。类似地，如果工具调用引发了错误（例如在输入验证期间），你可以对错误响应进行 Prompt 工程，清楚地传达具体、可执行的改进建议，而不是给出晦涩的错误代码或堆栈跟踪。

下面是一个被截断的工具响应示例：

![这张图展示了一个被截断的工具响应示例。](https://assets.claude.com/ab8215ec703f716da62dbab2da54367a99435667.png?w=2560&q=70&fm=webp&fit=max)

下面是一个没有帮助的错误响应示例：

![这张图展示了一个没有帮助的工具响应示例。](https://assets.claude.com/2445187904704fec8c50af0b950e310ba743fac2.png?w=2560&q=70&fm=webp&fit=max)

下面是一个有帮助的错误响应示例：

![这张图展示了一个有帮助的错误响应示例。](https://assets.claude.com/810661bd44a35fb273806ae95160040155978c3e.png?w=2560&q=70&fm=webp&fit=max)

*工具截断和错误响应可以引导 Agent 采取更节省 Token 的工具使用行为（使用过滤器或分页），或者给出格式正确的工具输入示例。*

### 对工具描述进行 Prompt 工程

现在我们来到改进工具最有效的方法之一：对工具描述和规格进行 Prompt 工程。由于这些内容会被加载到 Agent 的上下文中，它们可以共同引导 Agent 采取有效的工具调用行为。

在编写工具描述和规格时，想想你会如何向团队里的新员工描述你的工具。考虑你可能隐含带入的上下文——专门的查询格式、小众术语的定义、底层资源之间的关系——并把它明确写出来。通过清晰描述预期的输入和输出（并用严格的数据模型加以约束）来避免歧义。特别是，输入参数的命名应该没有歧义：与其把参数命名为 `user`，不如命名为 `user_id`。

借助评估，你可以更有信心地衡量 Prompt 工程的效果。即使是对工具描述的小幅改进，也可能带来显著的提升。在我们对工具描述做了精确改进之后，Claude Sonnet 3.5 在 [SWE-bench Verified](https://www.anthropic.com/engineering/swe-bench-sonnet) 评估上取得了最先进的成绩，错误率大幅下降，任务完成率也得到提升。

你可以在我们的[开发者指南](https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/implement-tool-use#best-practices-for-tool-definitions)中找到关于工具定义的其他最佳实践。如果你在为 Claude 构建工具，我们还建议阅读工具是如何被动态加载到 Claude 的[系统 Prompt](https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/implement-tool-use#tool-use-system-prompt) 中的。最后，如果你在为 MCP 服务器编写工具，[工具注解（tool annotations）](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)有助于说明哪些工具需要开放世界访问或会做出破坏性更改。

## 展望未来

要为 Agent 构建高效的工具，我们需要把软件开发实践从可预测的确定性模式，重新调整为非确定性模式。

通过本文所述的迭代式、评估驱动的过程，我们找出了成功工具的一些一致模式：高效的工具是经过有意设计、定义清晰的，会审慎地使用 Agent 的上下文，能够在多样的工作流中组合使用，并让 Agent 能够直观地解决现实世界的任务。

未来，我们预计 Agent 与世界交互的具体机制会不断演进——从 MCP 协议的更新，到底层 LLM 本身的升级。通过对 Agent 工具采取系统化、评估驱动的改进方法，我们可以确保随着 Agent 能力的提升，它们所使用的工具也会同步演进。

## 致谢

本文由 Ken A 撰写，并得到来自以下团队同事的宝贵贡献：研究团队（Barry Zhang、Zachary Witten、Daniel Jiang、Matt Bell、Maggie Vo）、MCP 团队（Theodora Chu、John Welsh、David Soria Parra、Adam Jones）、产品工程团队（Santiago Seira）、市场团队（Molly Vorwerck）、设计团队（Drew Roper）以及应用 AI 团队（Christian Ryan、Alexander Bricken）。

<sup>1</sup> 不包括对底层 LLM 本身的训练。
