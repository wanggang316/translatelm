---
title: "在 Claude 开发者平台上推出高级工具使用功能"
originalTitle: "Introducing advanced tool use on the Claude Developer Platform"
date: 2025-11-24
originalUrl: https://www.anthropic.com/research/advanced-tool-use
author: Bin Wu
source: Anthropic
lang: zh
tags: ["Tool Use", "MCP", "上下文工程"]
---

# 在 Claude 开发者平台上推出高级工具使用功能

AI Agent 的未来，是模型能够在数百甚至数千个工具之间无缝工作。一个 IDE 助手，集成 git 操作、文件操作、包管理器、测试框架和部署流水线。一个运营协调者，同时连接 Slack、GitHub、Google Drive、Jira、公司数据库以及几十个 MCP 服务器。

要[构建高效的 Agent](https://www.anthropic.com/research/building-effective-agents)，它们需要能够使用不受限制的工具库，而不必预先把每个工具定义都塞进上下文。我们关于[结合 MCP 使用代码执行](https://www.anthropic.com/engineering/code-execution-with-mcp)的博文讨论过，工具结果和工具定义有时会在 Agent 读取请求之前就消耗 50,000 多个 Token。Agent 应该按需发现和加载工具，只保留与当前任务相关的内容。

Agent 还需要能够从代码中调用工具。使用自然语言工具调用时，每次调用都需要一次完整的推理过程，而中间结果无论是否有用，都会在上下文中不断堆积。代码天然适合循环、条件判断和数据转换等编排逻辑。Agent 需要能够根据当前任务，灵活地在代码执行和推理之间做出选择。

Agent 还需要通过示例学习正确的工具用法，而不只是依赖 Schema 定义。JSON Schema 定义了结构上什么是合法的，但无法表达使用模式：何时包含可选参数、哪些参数组合是合理的，或者你的 API 期望遵循哪些约定。

今天，我们发布三项让这一切成为可能的功能：

- **工具搜索工具（Tool Search Tool）**，让 Claude 能够使用搜索工具访问数千个工具，而不占用其上下文窗口
- **程序化工具调用（Programmatic Tool Calling）**，让 Claude 能够在代码执行环境中调用工具，减少对模型上下文窗口的影响
- **工具使用示例（Tool Use Examples）**，提供一种通用标准，用于展示如何有效地使用某个给定工具

在内部测试中，我们发现这些功能帮助我们构建出了用传统工具使用模式无法实现的东西。例如，**[Claude for Excel](https://www.claude.com/claude-for-excel)** 使用程序化工具调用来读取和修改包含数千行数据的电子表格，而不会使模型的上下文窗口过载。

根据我们的经验，我们相信这些功能为你能用 Claude 构建的东西开启了新的可能性。

[![视频缩略图](https://i.ytimg.com/vi/2MJDdzSXL74/maxresdefault.jpg)](https://www.youtube.com/watch?v=2MJDdzSXL74)

## 工具搜索工具

### 挑战

MCP 工具定义提供了重要的上下文，但随着接入的服务器越来越多，这些 Token 会不断累积。考虑一个接入五个服务器的配置：

- GitHub：35 个工具（约 26K Token）
- Slack：11 个工具（约 21K Token）
- Sentry：5 个工具（约 3K Token）
- Grafana：5 个工具（约 3K Token）
- Splunk：2 个工具（约 2K Token）

这 58 个工具在对话开始之前就消耗了大约 55K Token。再加上 Jira 等更多服务器（仅 Jira 就要用掉约 17K Token），你很快就会接近 100K+ Token 的开销。在 Anthropic，我们见过工具定义在优化之前消耗 134K Token 的情况。

但 Token 成本并不是唯一的问题。最常见的失败是选错工具和参数不正确，尤其是当工具名称相似时，例如 `notification-send-user` 与 `notification-send-channel`。

### 我们的解决方案

工具搜索工具不是预先加载所有工具定义，而是按需发现工具。Claude 只能看到当前任务实际需要的工具。

![工具搜索工具示意图](https://assets.claude.com/f359296f770706608901eadaffbff4ca0b67874c.png?w=2560&q=70&fm=webp&fit=max)

*工具搜索工具保留了 191,300 个 Token 的上下文，而 Claude 的传统方法只保留 122,800 个。*

传统方法：

- 预先加载所有工具定义（50 多个 MCP 工具约 72K Token）
- 对话历史和系统 Prompt 争夺剩余空间
- 在开始任何工作之前，上下文总消耗约 77K Token

使用工具搜索工具：

- 预先只加载工具搜索工具（约 500 Token）
- 按需发现所需工具（3-5 个相关工具，约 3K Token）
- 上下文总消耗约 8.7K Token，保留了 95% 的上下文窗口

这意味着 Token 用量减少了 85%，同时仍能访问你的完整工具库。内部测试表明，在处理大型工具库时，启用工具搜索工具后 MCP 评估的准确率有显著提升。Opus 4 从 49% 提升到 74%，Opus 4.5 从 79.5% 提升到 88.1%。

### 工具搜索工具的工作原理

工具搜索工具让 Claude 能够动态发现工具，而不是预先加载所有定义。你把所有工具定义提供给 API，但用 `defer_loading: true` 标记工具，使它们可以按需被发现。被延迟加载的工具最初不会加载到 Claude 的上下文中。Claude 只能看到工具搜索工具本身，以及任何 `defer_loading: false` 的工具（你最关键、最常用的工具）。

当 Claude 需要特定能力时，它会搜索相关工具。工具搜索工具返回匹配工具的引用，这些引用随后会在 Claude 的上下文中展开为完整定义。

例如，如果 Claude 需要与 GitHub 交互，它会搜索 "github"，这样只有 `github.createPullRequest` 和 `github.listIssues` 会被加载——而不是来自 Slack、Jira 和 Google Drive 的其他 50 多个工具。

这样，Claude 既能访问你的完整工具库，又只需为实际需要的工具支付 Token 成本。

**关于 Prompt 缓存的说明：** 工具搜索工具不会破坏 Prompt 缓存，因为延迟加载的工具从一开始就被排除在初始 Prompt 之外。它们只有在 Claude 搜索之后才会被加入上下文，因此你的系统 Prompt 和核心工具定义仍然可以被缓存。

**实现：**

```
{
  "tools": [
    // Include a tool search tool (regex, BM25, or custom)
    {"type": "tool_search_tool_regex_20251119", "name": "tool_search_tool_regex"},

    // Mark tools for on-demand discovery
    {
      "name": "github.createPullRequest",
      "description": "Create a pull request",
      "input_schema": {...},
      "defer_loading": true
    }
    // ... hundreds more deferred tools with defer_loading: true
  ]
}
```

对于 MCP 服务器，你可以延迟加载整个服务器，同时保持某些高频使用的工具处于加载状态：

```
{
  "type": "mcp_toolset",
  "mcp_server_name": "google-drive",
  "default_config": {"defer_loading": true}, # defer loading the entire server
  "configs": {
    "search_files": {
"defer_loading": false
    }  // Keep most used tool loaded
  }
}
```

Claude 开发者平台开箱即用地提供基于正则表达式和基于 BM25 的搜索工具，但你也可以使用嵌入或其他策略实现自定义搜索工具。

### 何时使用工具搜索工具

与任何架构决策一样，启用工具搜索工具也涉及取舍。该功能会在工具调用之前增加一个搜索步骤，因此当上下文节省和准确率提升超过额外延迟时，它的投资回报率最高。

**适合使用的情况：**

- 工具定义消耗超过 10K Token
- 遇到工具选择准确率问题
- 构建接入多个服务器的 MCP 驱动系统
- 有 10 个以上可用工具

**收益较小的情况：**

- 工具库较小（少于 10 个工具）
- 所有工具在每次会话中都被频繁使用
- 工具定义很紧凑

## 程序化工具调用

### 挑战

随着工作流变得越来越复杂，传统的工具调用会造成两个根本性问题：

- **中间结果造成的上下文污染**：当 Claude 分析一个 10MB 的日志文件以查找错误模式时，整个文件都会进入它的上下文窗口，尽管 Claude 只需要一份错误频率的汇总。当跨多个表获取客户数据时，每条记录无论是否相关都会累积在上下文中。这些中间结果会消耗大量 Token 预算，甚至可能把重要信息完全挤出上下文窗口。
- **推理开销和手动综合**：每次工具调用都需要一次完整的模型推理过程。收到结果后，Claude 必须"目测"数据以提取相关信息、推理各部分如何相互关联，并决定下一步做什么——这一切都通过自然语言处理完成。一个包含五次工具调用的工作流意味着五次推理过程，再加上 Claude 解析每个结果、比较数值并综合结论。这既慢又容易出错。

### 我们的解决方案

程序化工具调用让 Claude 能够通过代码而不是逐次的 API 往返来编排工具。Claude 不再一次请求一个工具、并把每个结果都返回到它的上下文中，而是编写代码来调用多个工具、处理它们的输出，并控制哪些信息真正进入它的上下文窗口。

Claude 擅长编写代码，让它用 Python 而不是通过自然语言工具调用来表达编排逻辑，可以获得更可靠、更精确的控制流。循环、条件判断、数据转换和错误处理都在代码中显式表达，而不是隐含在 Claude 的推理中。

#### 示例：预算合规检查

考虑一个常见的业务任务："哪些团队成员超出了他们第三季度的差旅预算？"

你有三个可用工具：

- `get_team_members(department)` - 返回团队成员列表及其 ID 和级别
- `get_expenses(user_id, quarter)` - 返回某个用户的费用明细
- `get_budget_by_level(level)` - 返回某个员工级别的预算上限

**传统方法**：

- 获取团队成员 → 20 人
- 为每个人获取其第三季度的费用 → 20 次工具调用，每次返回 50-100 条明细（机票、酒店、餐饮、收据）
- 按员工级别获取预算上限
- 所有这些都会进入 Claude 的上下文：2,000 多条费用明细（50 KB 以上）
- Claude 手动汇总每个人的费用，查找其预算，并把费用与预算上限进行比较
- 与模型之间更多的往返，大量的上下文消耗

**使用程序化工具调用**：

每个工具结果不再返回给 Claude，而是由 Claude 编写一个 Python 脚本来编排整个工作流。该脚本在代码执行工具（一个沙箱环境）中运行，在需要你的工具返回结果时暂停。当你通过 API 返回工具结果时，这些结果由脚本处理，而不是被模型消耗。脚本继续执行，Claude 只能看到最终输出。

![程序化工具调用流程](https://assets.claude.com/65737d69a3290ed5c1f3c3b8dc873645a9dcc2eb.png?w=2560&q=70&fm=webp&fit=max)

*程序化工具调用让 Claude 能够通过代码而不是逐次的 API 往返来编排工具，从而实现并行的工具执行。*

以下是 Claude 为预算合规任务编写的编排代码：

```
team = await get_team_members("engineering")

# Fetch budgets for each unique level
levels = list(set(m["level"] for m in team))
budget_results = await asyncio.gather(*[
    get_budget_by_level(level) for level in levels
])

# Create a lookup dictionary: {"junior": budget1, "senior": budget2, ...}
budgets = {level: budget for level, budget in zip(levels, budget_results)}

# Fetch all expenses in parallel
expenses = await asyncio.gather(*[
    get_expenses(m["id"], "Q3") for m in team
])

# Find employees who exceeded their travel budget
exceeded = []
for member, exp in zip(team, expenses):
    budget = budgets[member["level"]]
    total = sum(e["amount"] for e in exp)
    if total > budget["travel_limit"]:
        exceeded.append({
            "name": member["name"],
            "spent": total,
            "limit": budget["travel_limit"]
        })

print(json.dumps(exceeded))
```

Claude 的上下文只接收最终结果：超出预算的那两到三个人。2,000 多条明细、中间的汇总以及预算查询都不会影响 Claude 的上下文，消耗从 200KB 的原始费用数据降到仅 1KB 的结果。

效率提升非常显著：

- **节省 Token**：通过把中间结果挡在 Claude 的上下文之外，PTC 大幅降低了 Token 消耗。在复杂的研究任务上，平均用量从 43,588 个 Token 降到 27,297 个，减少了 37%。
- **降低延迟**：每次 API 往返都需要模型推理（数百毫秒到数秒）。当 Claude 在一个代码块中编排 20 多次工具调用时，你可以省去 19 次以上的推理过程。API 负责处理工具执行，无需每次都返回给模型。
- **提高准确率**：通过编写显式的编排逻辑，Claude 比在自然语言中同时处理多个工具结果时犯的错误更少。内部知识检索从 25.6% 提升到 28.5%；[GIA 基准](https://arxiv.org/abs/2311.12983)从 46.5% 提升到 51.2%。

生产环境中的工作流涉及杂乱的数据、条件逻辑和需要扩展的操作。程序化工具调用让 Claude 能够以编程方式处理这种复杂性，同时把注意力集中在可执行的结果上，而不是原始数据处理上。

### 程序化工具调用的工作原理

#### 1. 把工具标记为可从代码中调用

在工具中加入 code\_execution，并设置 allowed\_callers，让工具选择启用程序化执行：

```
{
  "tools": [
    {
      "type": "code_execution_20250825",
      "name": "code_execution"
    },
    {
      "name": "get_team_members",
      "description": "Get all members of a department...",
      "input_schema": {...},
      "allowed_callers": ["code_execution_20250825"] # opt-in to programmatic tool calling
    },
    {
      "name": "get_expenses",
 	...
    },
    {
      "name": "get_budget_by_level",
	...
    }
  ]
}
```

API 会把这些工具定义转换为 Claude 可以调用的 Python 函数。

#### 2. Claude 编写编排代码

Claude 不再一次请求一个工具，而是生成 Python 代码：

```
{
  "type": "server_tool_use",
  "id": "srvtoolu_abc",
  "name": "code_execution",
  "input": {
    "code": "team = get_team_members('engineering')\n..." # the code example above
  }
}
```

#### 3. 工具执行时不会进入 Claude 的上下文

当代码调用 get\_expenses() 时，你会收到一个带有 caller 字段的工具请求：

```
{
  "type": "tool_use",
  "id": "toolu_xyz",
  "name": "get_expenses",
  "input": {"user_id": "emp_123", "quarter": "Q3"},
  "caller": {
    "type": "code_execution_20250825",
    "tool_id": "srvtoolu_abc"
  }
}
```

你提供结果，该结果会在代码执行环境中处理，而不是进入 Claude 的上下文。这个请求-响应循环会针对代码中的每次工具调用重复进行。

#### 4. 只有最终输出进入上下文

代码运行结束后，只有代码的结果会返回给 Claude：

```
{
  "type": "code_execution_tool_result",
  "tool_use_id": "srvtoolu_abc",
  "content": {
    "stdout": "[{\"name\": \"Alice\", \"spent\": 12500, \"limit\": 10000}...]"
  }
}
```

这就是 Claude 看到的全部内容，而不是过程中处理的 2000 多条费用明细。

### 何时使用程序化工具调用

程序化工具调用会在你的工作流中增加一个代码执行步骤。当 Token 节省、延迟改善和准确率提升足够显著时，这些额外开销是值得的。

**收益最大的情况：**

- 处理大型数据集，而你只需要聚合结果或摘要
- 运行包含三个或更多相互依赖的工具调用的多步骤工作流
- 在 Claude 看到工具结果之前对其进行过滤、排序或转换
- 处理中间数据不应影响 Claude 推理的任务
- 对许多条目运行并行操作（例如检查 50 个端点）

**收益较小的情况：**

- 进行简单的单工具调用
- 处理 Claude 应该看到所有中间结果并对其推理的任务
- 运行响应较小的快速查询

## 工具使用示例

### 挑战

JSON Schema 擅长定义结构——类型、必填字段、允许的枚举值——但它无法表达使用模式：何时包含可选参数、哪些参数组合是合理的，或者你的 API 期望遵循哪些约定。

考虑一个支持工单 API：

```
{
  "name": "create_ticket",
  "input_schema": {
    "properties": {
      "title": {"type": "string"},
      "priority": {"enum": ["low", "medium", "high", "critical"]},
      "labels": {"type": "array", "items": {"type": "string"}},
      "reporter": {
        "type": "object",
        "properties": {
          "id": {"type": "string"},
          "name": {"type": "string"},
          "contact": {
            "type": "object",
            "properties": {
              "email": {"type": "string"},
              "phone": {"type": "string"}
            }
          }
        }
      },
      "due_date": {"type": "string"},
      "escalation": {
        "type": "object",
        "properties": {
          "level": {"type": "integer"},
          "notify_manager": {"type": "boolean"},
          "sla_hours": {"type": "integer"}
        }
      }
    },
    "required": ["title"]
  }
}
```

Schema 定义了什么是合法的，但留下了一些关键问题没有回答：

- **格式歧义：** `due_date` 应该使用 "2024-11-06"、"Nov 6, 2024"，还是 "2024-11-06T00:00:00Z"？
- **ID 约定：** `reporter.id` 是 UUID、"USR-12345"，还是仅仅 "12345"？
- **嵌套结构的用法：** Claude 应该在什么时候填充 `reporter.contact`？
- **参数相关性：** `escalation.level` 和 `escalation.sla_hours` 与优先级有什么关系？

这些歧义可能导致格式错误的工具调用和不一致的参数使用。

### 我们的解决方案

工具使用示例让你可以直接在工具定义中提供示例工具调用。与其只依赖 Schema，不如向 Claude 展示具体的使用模式：

```
{
    "name": "create_ticket",
    "input_schema": { /* same schema as above */ },
    "input_examples": [
      {
        "title": "Login page returns 500 error",
        "priority": "critical",
        "labels": ["bug", "authentication", "production"],
        "reporter": {
          "id": "USR-12345",
          "name": "Jane Smith",
          "contact": {
            "email": "jane@acme.com",
            "phone": "+1-555-0123"
          }
        },
        "due_date": "2024-11-06",
        "escalation": {
          "level": 2,
          "notify_manager": true,
          "sla_hours": 4
        }
      },
      {
        "title": "Add dark mode support",
        "labels": ["feature-request", "ui"],
        "reporter": {
          "id": "USR-67890",
          "name": "Alex Chen"
        }
      },
      {
        "title": "Update API documentation"
      }
    ]
  }
```

从这三个示例中，Claude 可以学到：

- **格式约定**：日期使用 YYYY-MM-DD，用户 ID 遵循 USR-XXXXX 格式，标签使用 kebab-case
- **嵌套结构模式**：如何构造 reporter 对象及其嵌套的 contact 对象
- **可选参数的相关性**：严重 bug 包含完整的联系信息 + 带有紧迫 SLA 的升级信息；功能请求包含 reporter，但没有联系信息/升级信息；内部任务只有 title

在我们自己的内部测试中，工具使用示例使复杂参数处理的准确率从 72% 提升到 90%。

### 何时使用工具使用示例

工具使用示例会给工具定义增加 Token，因此当准确率提升超过额外成本时，它们最有价值。

**收益最大的情况：**

- 复杂的嵌套结构，合法的 JSON 并不意味着用法正确
- 有许多可选参数、且参数包含模式很重要的工具
- 具有 Schema 中未体现的领域特定约定的 API
- 相似的工具，示例可以澄清该使用哪一个（例如 `create_ticket` 与 `create_incident`）

**收益较小的情况：**

- 用法显而易见的简单单参数工具
- Claude 已经理解的标准格式，如 URL 或电子邮件地址
- 更适合通过 JSON Schema 约束处理的验证问题

## 最佳实践

构建能在现实世界中采取行动的 Agent，意味着要同时应对规模、复杂性和精确性。这三项功能协同工作，解决工具使用工作流中不同的瓶颈。以下是如何有效地组合使用它们。

### 有策略地叠加功能

并不是每个 Agent 在每个任务上都需要使用全部三项功能。从你最大的瓶颈开始：

- 工具定义导致上下文膨胀 → 工具搜索工具
- 大量中间结果污染上下文 → 程序化工具调用
- 参数错误和格式错误的调用 → 工具使用示例

这种聚焦的方法让你能够解决限制 Agent 性能的具体约束，而不是一开始就增加复杂性。

然后根据需要叠加其他功能。它们是互补的：工具搜索工具确保找到正确的工具，程序化工具调用确保高效执行，工具使用示例确保正确调用。

### 配置工具搜索工具以改善发现效果

工具搜索会匹配名称和描述，因此清晰、描述性强的定义能提高发现的准确率。

```
// Good
{
    "name": "search_customer_orders",
    "description": "Search for customer orders by date range, status, or total amount. Returns order details including items, shipping, and payment info."
}

// Bad
{
    "name": "query_db_orders",
    "description": "Execute order query"
}
```

在系统 Prompt 中加入指导，让 Claude 知道有哪些工具可用：

```
You have access to tools for Slack messaging, Google Drive file management, 
Jira ticket tracking, and GitHub repository operations. Use the tool search 
to find specific capabilities.
```

让你最常用的三到五个工具始终保持加载，其余工具延迟加载。这在常用操作的即时访问与其他所有工具的按需发现之间取得了平衡。

### 配置程序化工具调用以确保正确执行

由于 Claude 会编写代码来解析工具输出，请清楚地记录返回格式。这有助于 Claude 编写正确的解析逻辑：

```
{
    "name": "get_orders",
    "description": "Retrieve orders for a customer.
Returns:
    List of order objects, each containing:
    - id (str): Order identifier
    - total (float): Order total in USD
    - status (str): One of 'pending', 'shipped', 'delivered'
    - items (list): Array of {sku, quantity, price}
    - created_at (str): ISO 8601 timestamp"
}
```

以下是适合启用程序化编排的工具类型：

- 可以并行运行的工具（相互独立的操作）
- 可以安全重试的操作（幂等操作）

### 配置工具使用示例以提高参数准确率

编写示例时以行为清晰为目标：

- 使用真实的数据（真实的城市名、合理的价格，而不是 "string" 或 "value"）
- 展示多样性，包括最少参数、部分参数和完整参数的模式
- 保持简洁：每个工具 1-5 个示例
- 聚焦于歧义之处（只在无法从 Schema 看出正确用法的地方添加示例）

## 开始使用

这些功能目前处于测试阶段。要启用它们，请添加 beta 请求头，并包含你需要的工具：

```
client.beta.messages.create(
    betas=["advanced-tool-use-2025-11-20"],
    model="claude-sonnet-4-5-20250929",
    max_tokens=4096,
    tools=[
        {"type": "tool_search_tool_regex_20251119", "name": "tool_search_tool_regex"},
        {"type": "code_execution_20250825", "name": "code_execution"},
        # Your tools with defer_loading, allowed_callers, and input_examples
    ]
)
```

有关详细的 API 文档和 SDK 示例，请参阅：

- 工具搜索工具的[文档](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool)和 [cookbook](https://github.com/anthropics/claude-cookbooks/blob/main/tool_use/tool_search_with_embeddings.ipynb)
- 程序化工具调用的[文档](https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling)和 [cookbook](https://github.com/anthropics/claude-cookbooks/blob/main/tool_use/programmatic_tool_calling_ptc.ipynb)
- 工具使用示例的[文档](https://platform.claude.com/docs/en/agents-and-tools/tool-use/implement-tool-use#providing-tool-use-examples)

这些功能让工具使用从简单的函数调用走向智能编排。随着 Agent 处理跨越几十个工具和大型数据集的更复杂工作流，动态发现、高效执行和可靠调用将成为基础能力。

我们期待看到你构建的作品。

## 致谢

本文由 Bin Wu 撰写，Adam Jones、Artur Renault、Henry Tay、Jake Noble、Noah Picard、Sam Jiang 以及 Claude 开发者平台团队也做出了贡献。这项工作建立在 Chris Gorgolewski、Daniel Jiang、Jeremy Fox 和 Mike Lambert 的基础研究之上。我们还从整个 AI 生态中汲取了灵感，包括 [Joel Pobar 的 LLMVM](https://github.com/9600dev/llmvm)、[Cloudflare 的 Code Mode](https://blog.cloudflare.com/code-mode/) 以及[作为 MCP 的代码执行](https://www.anthropic.com/engineering/code-execution-with-mcp)。特别感谢 Andy Schumeister、Hamish Kerr、Keir Bradwell、Matt Bleifer 和 Molly Vorwerck 的支持。
