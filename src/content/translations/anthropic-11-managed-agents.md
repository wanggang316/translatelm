---
title: "扩展 Managed Agents：将大脑与双手解耦"
originalTitle: "Scaling Managed Agents: Decoupling the brain from the hands"
date: 2026-04-08
originalUrl: https://www.anthropic.com/research/managed-agents
author: Lance Martin, Gabe Cemaj, Michael Cohen
source: Anthropic
lang: zh
tags: ["Agent", "Harness", "Managed Agents"]
---

*按照我们的[文档](https://platform.claude.com/docs/en/managed-agents/overview)开始使用 Claude Managed Agents。*

工程博客上一个反复出现的话题，是如何[构建有效的 Agent](https://www.anthropic.com/engineering/building-effective-agents)，以及如何为[长时运行的工作](https://www.anthropic.com/engineering/harness-design-long-running-apps)[设计 Harness](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)。贯穿这些工作的一条共同主线是：Harness 编码了关于 Claude 自身做不到什么的假设。然而，这些假设需要经常受到质疑，因为随着模型的进步，它们可能会[变得过时](http://www.incompleteideas.net/IncIdeas/BitterLesson.html)。

仅举一例：在之前的工作中，[我们发现](https://www.anthropic.com/engineering/harness-design-long-running-apps) Claude Sonnet 4.5 在感觉到自己的上下文上限即将到来时，会过早地结束任务——这种行为有时被称为“上下文焦虑”（context anxiety）。我们通过在 Harness 中加入上下文重置来解决这个问题。但当我们把同一个 Harness 用在 Claude Opus 4.5 上时，发现这种行为已经消失了。这些重置变成了累赘。

我们预计 Harness 会持续演进。因此，我们构建了 Managed Agents：Claude Platform 中的一项托管服务，通过一小组旨在比任何特定实现——包括我们今天所运行的实现——更持久的接口，代表你运行长周期的 Agent。

构建 Managed Agents 意味着要解决计算机领域的一个老问题：如何为一个面向“[尚未被想到的程序](http://www.catb.org/esr/writings/taoup/html/ch03s01.html)”的系统设计。几十年前，操作系统通过将硬件虚拟化为抽象——*进程、文件*——解决了这个问题，这些抽象足够通用，可以服务于当时尚不存在的程序。这些抽象比硬件更持久。`read()` 命令并不关心它访问的是 20 世纪 70 年代的磁盘组，还是现代的 SSD。上层的抽象保持稳定，而底层的实现则可以自由变化。

Managed Agents 遵循同样的模式。我们把 Agent 的各个组成部分虚拟化了：会话（session，记录所发生一切的仅追加日志）、Harness（调用 Claude 并将 Claude 的工具调用路由到相关基础设施的循环），以及沙箱（sandbox，Claude 可以在其中运行代码和编辑文件的执行环境）。这使得每一部分的实现都可以被替换，而不会影响其他部分。我们对这些接口的形态有自己的主张，但对接口背后运行的是什么则不作限定。

![Managed Agents 架构示意图：中央的 Harness 分别与左侧的 Session、右侧的 Sandbox、上方的 Tools + Resources / MCP 以及下方的 Orchestration 双向交互](https://assets.claude.com/903b624ada206b10753a24c6a1367e74a869165d.png?w=2560&q=70&fm=webp&fit=max)

## 不要养“宠物”

一开始，我们把所有 Agent 组件都放进了单个容器中，这意味着会话、Agent Harness 和沙箱共享同一个环境。这种做法有一些好处，包括文件编辑是直接的系统调用，而且不需要设计服务边界。

但通过把所有东西耦合到一个容器中，我们遇到了一个基础设施领域的老问题：我们养了一只[*宠物*](https://cloudscaling.com/blog/cloud-computing/the-history-of-pets-vs-cattle/)。在“宠物与牛群”（pets vs. cattle）的类比中，宠物是一个有名字、需要精心照料、你无法承受失去的个体，而牛群则是可以互换的。在我们的案例中，服务器就成了那只宠物；如果一个容器发生故障，会话就丢失了。如果一个容器没有响应，我们就得把它慢慢“护理”回健康状态。

护理容器意味着要调试那些没有响应、卡住的会话。我们唯一能看到内部情况的窗口是 WebSocket 事件流，但它无法告诉我们故障*发生在哪里*，这意味着 Harness 中的 bug、事件流中的丢包，或者容器离线，表现出来都是一样的。要弄清楚出了什么问题，工程师必须在容器内部打开一个 shell，但由于这个容器往往还存放着用户数据，这种做法实际上意味着我们缺乏调试能力。

第二个问题是，Harness 假定 Claude 所处理的一切都和它一起存放在容器中。当客户要求我们把 Claude 连接到他们的虚拟私有云时，他们要么必须将自己的网络与我们的网络对等互联，要么在自己的环境中运行我们的 Harness。当我们将 Harness 连接到不同的基础设施时，这个固化在 Harness 中的假设就成了问题。

## 将大脑与双手解耦

我们最终找到的解决方案，是把我们视为“大脑”（Claude 及其 Harness）的部分，与“双手”（执行操作的沙箱和工具）以及“会话”（会话事件的日志）都解耦开来。每一部分都成为一个对其他部分几乎不作假设的接口，并且每一部分都可以独立地发生故障或被替换。

**Harness 离开容器。** 将大脑与双手解耦，意味着 Harness 不再位于容器内部。它调用容器的方式与调用任何其他工具一样：`execute(name, input) → string`。容器变成了牛群。如果容器挂掉，Harness 会把这个故障当作工具调用错误捕获，并传回给 Claude。如果 Claude 决定重试，就可以用一个标准方案重新初始化一个新容器：`provision({resources})`。我们不再需要把故障的容器护理回健康状态。

**从 Harness 故障中恢复。** Harness 也变成了牛群。由于会话日志位于 Harness 之外，Harness 中没有任何东西需要在崩溃后存活下来。当一个 Harness 发生故障时，可以用 `wake(sessionId)` 重启一个新的 Harness，用 `getSession(id)` 取回事件日志，并从最后一个事件继续。在 Agent 循环期间，Harness 通过 `emitEvent(id, event)` 写入会话，以保留一份持久的事件记录。

![表格：列出 Session、Orchestration、Harness、Sandbox、Resources 和 Tools 各组件的接口（伪代码）以及可由什么来满足该接口](https://assets.claude.com/7e932a72d45541a6a8a7585181f10efbf018d5c8.png?w=2560&q=70&fm=webp&fit=max)

**安全边界。** 在耦合的设计中，Claude 生成的任何不可信代码都与凭证运行在同一个容器中——因此一次提示注入只需要说服 Claude 读取它自己的环境变量即可。一旦攻击者拿到这些 token，就可以生成新的、不受限制的会话，并把工作委派给它们。缩小权限范围是一个显而易见的缓解措施，但这编码了一个关于 Claude 用受限 token 做不到什么的假设——而 Claude 正变得越来越聪明。结构性的修复办法，是确保 token 永远无法从运行 Claude 所生成代码的沙箱中被访问到。

我们使用了两种模式来确保这一点。认证信息可以与资源捆绑在一起，也可以保存在沙箱之外的保险库（vault）中。对于 Git，我们在沙箱初始化期间使用每个仓库的访问 token 来克隆仓库，并将其配置到本地 git remote 中。Git 的 `push` 和 `pull` 可以在沙箱内部正常工作，而 Agent 自始至终都不会接触到 token 本身。对于自定义工具，我们支持 MCP，并将 OAuth token 存储在一个安全的保险库中。Claude 通过一个专用代理调用 MCP 工具；这个代理接收一个与会话关联的 token。然后，代理可以从保险库中取出相应的凭证，并向外部服务发起调用。Harness 自始至终都不知道任何凭证的存在。

## 会话不等于 Claude 的上下文窗口

长周期任务常常会超出 Claude 上下文窗口的长度，而解决这一问题的常规方法，都涉及对保留哪些内容做出不可逆的决定。我们在关于上下文工程的[先前工作](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)中探讨过这些技术。例如，压缩（compaction）让 Claude 保存其上下文窗口的摘要，而记忆工具（memory tool）让 Claude 把上下文写入文件，从而实现跨会话的学习。这可以与上下文裁剪（context trimming）结合使用，后者会选择性地移除某些 token，例如旧的工具结果或思考块。

但是，对选择性地保留或丢弃上下文做出不可逆的决定，可能会导致失败。很难知道未来的轮次会需要哪些 token。如果消息经过压缩步骤被转换，Harness 会把被压缩的消息从 Claude 的上下文窗口中移除，而这些消息只有在被存储的情况下才能恢复。先前的工作[已经探索过](https://arxiv.org/pdf/2512.24601)解决这一问题的方法，即将上下文存储为一个位于上下文窗口*之外*的对象。例如，上下文可以是 REPL 中的一个对象，LLM 通过编写代码对其进行过滤或切片，以编程方式访问它。

![示意图：Session 向 Harness 提供 Events，Harness 通过 getEvents 从 Session 读取事件](https://assets.claude.com/62203b5b91fee236b0e2752e96ff564044bcbc2a.png?w=2560&q=70&fm=webp&fit=max)

在 Managed Agents 中，会话提供了同样的好处，充当一个位于 Claude 上下文窗口之外的上下文对象。但上下文不是存储在沙箱或 REPL 中，而是持久地存储在会话日志中。接口 `getEvents(),` 允许大脑通过选取事件流中按位置划分的片段来查询上下文。这个接口可以灵活使用，让大脑可以从上次停止阅读的地方继续，回退到某个特定时刻之前的几个事件以查看事情的来龙去脉，或者重新读取某个特定操作之前的上下文。

任何获取到的事件，也可以在传入 Claude 的上下文窗口之前先在 Harness 中进行转换。这些转换可以是 Harness 所编码的任何内容，包括为了获得较高的提示缓存命中率而进行的上下文组织，以及上下文工程。我们把会话中可恢复的上下文存储，与 Harness 中任意的上下文管理这两件事分开处理，因为我们无法预测未来的模型需要什么样的具体上下文工程。这些接口把上下文管理推给了 Harness，只保证会话是持久的，并且可供查询。

## 多个大脑，多双手

**多个大脑。** 将大脑与双手解耦，解决了我们最早收到的客户抱怨之一。当团队希望 Claude 处理他们自己 VPC 中的资源时，唯一的途径是将他们的网络与我们的网络对等互联，因为存放 Harness 的容器假定所有资源都在它旁边。一旦 Harness 不再位于容器中，这个假设就不复存在了。同样的改动还带来了性能上的收益。当我们最初把大脑放在容器中时，意味着有多少个大脑就需要多少个容器。对于每个大脑来说，在那个容器被配置好之前都无法进行任何推理；每个会话都要预先承担完整的容器启动成本。每个会话，即使是那些永远不会接触沙箱的会话，也必须克隆仓库、启动进程、从我们的服务器获取待处理的事件。

这段空耗的时间体现在首 token 时间（time-to-first-token，TTFT）上，它衡量的是一个会话从接受工作到产生第一个响应 token 之间等待的时长。TTFT 是用户*感受*最明显的延迟。

将大脑与双手解耦，意味着容器只有在需要时，才由大脑通过工具调用 `(execute(name, input) → string)` 来配置。因此，一个并不马上需要容器的会话就不必等待容器。一旦编排层从会话日志中拉取到待处理的事件，推理就可以立即开始。采用这种架构后，我们的 p50 TTFT 下降了约 60%，p95 下降了超过 90%。扩展到多个大脑，只需要启动多个无状态的 Harness，并仅在需要时才将它们连接到双手。

**多双手。** 我们还希望能够把每个大脑连接到多双手。在实践中，这意味着 Claude 必须对多个执行环境进行推理，并决定把工作发送到哪里——这比在单个 shell 中操作是一项更难的认知任务。我们最初把大脑放在单个容器中，是因为早期的模型还没有能力做到这一点。随着智能水平的提升，单个容器反而成了限制：当那个容器发生故障时，我们会丢失大脑所触及的每一只手的状态。

将大脑与双手解耦，使每只手都成为一个工具，`execute(name, input) → string`：传入一个名称和输入，返回一个字符串。这个接口支持任何自定义工具、任何 MCP 服务器，以及我们自己的工具。Harness 并不知道沙箱是一个容器、一部手机，还是一个 Pokémon 模拟器。而且由于没有任何一只手与任何一个大脑耦合，大脑之间可以相互传递双手。

![示意图：多个堆叠的 Harness 与多个堆叠的 Sandbox 之间双向交互，表示多个大脑与多双手](https://assets.claude.com/1dff25b906f1c276cfb27c2a36638b1128dc4d2a.png?w=2560&q=70&fm=webp&fit=max)

## 结论

我们面临的挑战是一个老问题：如何为一个面向“尚未被想到的程序”的系统设计。操作系统之所以能够延续数十年，是因为它们把硬件虚拟化成了足够通用的抽象，可以服务于当时尚不存在的程序。通过 Managed Agents，我们的目标是设计一个能够容纳未来的 Harness、沙箱或 Claude 周围其他组件的系统。

本着同样的精神，Managed Agents 是一个元 Harness（meta-harness），它对 Claude 未来需要的*具体* Harness 不作限定。相反，它是一个拥有通用接口的系统，可以容纳许多不同的 Harness。例如，Claude Code 是一个出色的 Harness，我们在各种任务中广泛使用它。我们也已经展示过，针对特定任务的 Agent Harness 在狭窄领域中表现出色。Managed Agents 可以容纳其中任何一种，并随着时间的推移与 Claude 的智能水平相匹配。

元 Harness 设计意味着对 Claude 周围的接口有明确的主张：我们预计 Claude 将需要操作状态（会话）和执行计算（沙箱）的能力。我们也预计 Claude 将需要扩展到多个大脑和多双手的能力。我们设计这些接口，是为了让这些能力能够在长时间跨度内可靠且安全地运行。但我们不对 Claude 需要多少个大脑或双手、它们位于何处做任何假设。

## 致谢

作者：Lance Martin、Gabe Cemaj 和 Michael Cohen。感谢 N.T.A. 和 Jeremy Fox 就这些话题进行的有益讨论。特别感谢 Agents API 团队和 Jake Eaton 所做的贡献。
