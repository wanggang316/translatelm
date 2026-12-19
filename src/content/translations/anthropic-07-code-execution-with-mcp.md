---
title: "结合 MCP 的代码执行：构建更高效的 Agent"
originalTitle: "Code execution with MCP : Building more efficient agents"
date: 2025-11-04
originalUrl: https://www.anthropic.com/research/code-execution-with-mcp
author: Adam Jones、Conor Kelly
source: Anthropic
lang: zh
tags: ["MCP", "代码执行", "上下文工程"]
---

# 结合 MCP 的代码执行：构建更高效的 Agent

[Model Context Protocol（MCP）](https://modelcontextprotocol.io/) 是一个用于把 AI Agent 连接到外部系统的开放标准。传统上，把 Agent 连接到工具和数据，需要为每一对组合进行定制集成，这造成了碎片化和重复劳动，使真正互联的系统难以规模化。MCP 提供了一个通用协议——开发者只需在 Agent 中实现一次 MCP，就能接入整个集成生态。

自 2024 年 11 月推出 MCP 以来，它的采用速度很快：社区已经构建了数千个 [MCP 服务器](https://github.com/modelcontextprotocol/servers)，所有主流编程语言都有可用的 [SDK](https://modelcontextprotocol.io/docs/sdk)，业界也已把 MCP 采纳为连接 Agent 与工具和数据的事实标准。

如今，开发者经常构建能够访问数十个 MCP 服务器上数百乃至数千个工具的 Agent。然而，随着接入的工具数量增长，预先加载所有工具定义、并让中间结果经过上下文窗口，会拖慢 Agent 并增加成本。

在这篇博文中，我们将探讨代码执行如何让 Agent 更高效地与 MCP 服务器交互，在使用更少 Token 的同时处理更多工具。

## 工具带来的过多 Token 消耗使 Agent 效率降低

随着 MCP 使用规模扩大，有两种常见模式会增加 Agent 的成本和延迟：

1. 工具定义使上下文窗口过载；
2. 中间工具结果消耗额外的 Token。

### 1. 工具定义使上下文窗口过载

大多数 MCP 客户端会预先把所有工具定义直接加载到上下文中，并使用直接的工具调用语法把它们暴露给模型。这些工具定义可能是这样的：

```
gdrive.getDocument
     Description: Retrieves a document from Google Drive
     Parameters:
                documentId (required, string): The ID of the document to retrieve
                fields (optional, string): Specific fields to return
     Returns: Document object with title, body content, metadata, permissions, etc.
```

```
salesforce.updateRecord
    Description: Updates a record in Salesforce
    Parameters:
               objectType (required, string): Type of Salesforce object (Lead, Contact,      Account, etc.)
               recordId (required, string): The ID of the record to update
               data (required, object): Fields to update with their new values
     Returns: Updated record object with confirmation
```

工具描述会占用更多上下文窗口空间，增加响应时间和成本。在 Agent 连接到数千个工具的情况下，它们需要在读取请求之前处理数十万个 Token。

### 2. 中间工具结果消耗额外的 Token

大多数 MCP 客户端允许模型直接调用 MCP 工具。例如，你可能会要求 Agent："从 Google Drive 下载我的会议记录，并把它附加到 Salesforce 的销售线索上。"

模型会进行类似这样的调用：

```
TOOL CALL: gdrive.getDocument(documentId: "abc123")
        → returns "Discussed Q4 goals...\n[full transcript text]"
           (loaded into model context)

TOOL CALL: salesforce.updateRecord(
			objectType: "SalesMeeting",
			recordId: "00Q5f000001abcXYZ",
  			data: { "Notes": "Discussed Q4 goals...\n[full transcript text written out]" }
		)
		(model needs to write entire transcript into context again)
```

每个中间结果都必须经过模型。在这个例子中，完整的通话记录要流经模型两次。对于一场 2 小时的销售会议，这可能意味着要额外处理 50,000 个 Token。更大的文档甚至可能超出上下文窗口的限制，导致工作流中断。

面对大型文档或复杂的数据结构，模型在工具调用之间复制数据时可能更容易出错。

![展示 MCP 客户端如何与 MCP 服务器和 LLM 协作的示意图。](https://assets.claude.com/9ecf165020005c09a22a9472cee6309555485619.png?w=2560&q=70&fm=webp&fit=max)

*MCP 客户端把工具定义加载到模型的上下文窗口中，并编排一个消息循环，每次工具调用及其结果都会在操作之间经过模型。*

## 结合 MCP 的代码执行提升上下文效率

随着代码执行环境在 Agent 中变得越来越常见，一种解决方案是把 MCP 服务器作为代码 API 而不是直接的工具调用来呈现。这样 Agent 就可以编写代码来与 MCP 服务器交互。这种方法同时解决了上述两个挑战：Agent 可以只加载所需的工具，并在执行环境中处理数据，然后再把结果传回模型。

实现这一点有多种方式。一种方法是根据已连接的 MCP 服务器上所有可用的工具生成一个文件树。下面是一个使用 TypeScript 的实现：

```
servers
├── google-drive
│   ├── getDocument.ts
│   ├── ... (other tools)
│   └── index.ts
├── salesforce
│   ├── updateRecord.ts
│   ├── ... (other tools)
│   └── index.ts
└── ... (other servers)
```

然后，每个工具对应一个文件，类似这样：

```
// ./servers/google-drive/getDocument.ts
import { callMCPTool } from "../../../client.js";

interface GetDocumentInput {
  documentId: string;
}

interface GetDocumentResponse {
  content: string;
}

/* Read a document from Google Drive */
export async function getDocument(input: GetDocumentInput): Promise<GetDocumentResponse> {
  return callMCPTool<GetDocumentResponse>('google_drive__get_document', input);
}
```

上面从 Google Drive 到 Salesforce 的例子就变成了如下代码：

```
// Read transcript from Google Docs and add to Salesforce prospect
import * as gdrive from './servers/google-drive';
import * as salesforce from './servers/salesforce';

const transcript = (await gdrive.getDocument({ documentId: 'abc123' })).content;
await salesforce.updateRecord({
  objectType: 'SalesMeeting',
  recordId: '00Q5f000001abcXYZ',
  data: { Notes: transcript }
});
```

Agent 通过浏览文件系统来发现工具：列出 `./servers/` 目录以找到可用的服务器（如 `google-drive` 和 `salesforce`），然后读取它需要的具体工具文件（如 `getDocument.ts` 和 `updateRecord.ts`），以了解每个工具的接口。这让 Agent 能够只加载当前任务所需的定义。这将 Token 用量从 150,000 个减少到 2,000 个——时间和成本节省了 98.7%**。**

Cloudflare [发布了类似的发现](https://blog.cloudflare.com/code-mode/)，并把结合 MCP 的代码执行称为 "Code Mode"。核心洞见是相同的：LLM 擅长编写代码，开发者应该利用这一优势，构建能更高效地与 MCP 服务器交互的 Agent。

## 结合 MCP 使用代码执行的好处

结合 MCP 的代码执行让 Agent 能够通过按需加载工具、在数据到达模型之前进行过滤，以及在单个步骤中执行复杂逻辑，更高效地使用上下文。使用这种方法还有安全和状态管理方面的好处。

### 渐进式披露

模型非常擅长浏览文件系统。把工具作为文件系统上的代码来呈现，让模型能够按需读取工具定义，而不是一开始就读取全部定义。

另一种做法是在服务器上添加一个 `search_tools` 工具，用于查找相关定义。例如，在使用上面假设的 Salesforce 服务器时，Agent 搜索 "salesforce"，并只加载当前任务所需的那些工具。在 `search_tools` 工具中加入一个详细程度参数，让 Agent 能够选择所需的详细程度（例如仅名称、名称加描述，或包含 Schema 的完整定义），也有助于 Agent 节省上下文并高效地找到工具。

### 上下文高效的工具结果

在处理大型数据集时，Agent 可以在代码中过滤和转换结果，然后再返回。以获取一个 10,000 行的电子表格为例：

```
// Without code execution - all rows flow through context
TOOL CALL: gdrive.getSheet(sheetId: 'abc123')
        → returns 10,000 rows in context to filter manually

// With code execution - filter in the execution environment
const allRows = await gdrive.getSheet({ sheetId: 'abc123' });
const pendingOrders = allRows.filter(row => 
  row["Status"] === 'pending'
);
console.log(`Found ${pendingOrders.length} pending orders`);
console.log(pendingOrders.slice(0, 5)); // Only log first 5 for review
```

Agent 看到的是 5 行，而不是 10,000 行。类似的模式也适用于聚合、跨多个数据源的连接，或提取特定字段——所有这些都不会使上下文窗口膨胀。

#### 更强大、更节省上下文的控制流

循环、条件判断和错误处理可以用熟悉的代码模式完成，而不必串联单个工具调用。例如，如果你需要在 Slack 中等待一条部署通知，Agent 可以这样写：

```
let found = false;
while (!found) {
  const messages = await slack.getChannelHistory({ channel: 'C123456' });
  found = messages.some(m => m.text.includes('deployment complete'));
  if (!found) await new Promise(r => setTimeout(r, 5000));
}
console.log('Deployment notification received');
```

与通过 Agent 循环在 MCP 工具调用和休眠命令之间来回切换相比，这种方法更高效。

此外，能够写出一棵会被执行的条件判断树，还能节省"首 Token 时间"延迟：Agent 不必等待模型去评估 if 语句，而是可以让代码执行环境来完成。

### 保护隐私的操作

当 Agent 结合 MCP 使用代码执行时，中间结果默认会留在执行环境中。这样，Agent 只能看到你明确记录或返回的内容，这意味着你不希望与模型共享的数据可以流经你的工作流，而从不进入模型的上下文。

对于更敏感的工作负载，Agent 运行框架（harness）可以自动对敏感数据进行 Token 化。例如，假设你需要把电子表格中的客户联系方式导入 Salesforce。Agent 会这样写：

```
const sheet = await gdrive.getSheet({ sheetId: 'abc123' });
for (const row of sheet.rows) {
  await salesforce.updateRecord({
    objectType: 'Lead',
    recordId: row.salesforceId,
    data: { 
      Email: row.email,
      Phone: row.phone,
      Name: row.name
    }
  });
}
console.log(`Updated ${sheet.rows.length} leads`);
```

MCP 客户端会拦截数据，并在 PII 到达模型之前对其进行 Token 化：

```
// What the agent would see, if it logged the sheet.rows:
[
  { salesforceId: '00Q...', email: '[EMAIL_1]', phone: '[PHONE_1]', name: '[NAME_1]' },
  { salesforceId: '00Q...', email: '[EMAIL_2]', phone: '[PHONE_2]', name: '[NAME_2]' },
  ...
]
```

之后，当这些数据在另一次 MCP 工具调用中被共享时，会通过在 MCP 客户端中查找来还原。真实的电子邮件地址、电话号码和姓名从 Google Sheets 流向 Salesforce，但从不经过模型。这可以防止 Agent 意外记录或处理敏感数据。你还可以利用这一点定义确定性的安全规则，选择数据可以从哪里流入、流向哪里。

### 状态持久化与技能

具有文件系统访问权限的代码执行让 Agent 能够在多次操作之间保持状态。Agent 可以把中间结果写入文件，从而恢复工作并跟踪进度：

```
const leads = await salesforce.query({ 
  query: 'SELECT Id, Email FROM Lead LIMIT 1000' 
});
const csvData = leads.map(l => `${l.Id},${l.Email}`).join('\n');
await fs.writeFile('./workspace/leads.csv', csvData);

// Later execution picks up where it left off
const saved = await fs.readFile('./workspace/leads.csv', 'utf-8');
```

Agent 还可以把自己的代码持久化为可复用的函数。一旦 Agent 为某个任务写出了可用的代码，它就可以保存该实现以供将来使用：

```
// In ./skills/save-sheet-as-csv.ts
import * as gdrive from './servers/google-drive';
export async function saveSheetAsCsv(sheetId: string) {
  const data = await gdrive.getSheet({ sheetId });
  const csv = data.map(row => row.join(',')).join('\n');
  await fs.writeFile(`./workspace/sheet-${sheetId}.csv`, csv);
  return `./workspace/sheet-${sheetId}.csv`;
}

// Later, in any agent execution:
import { saveSheetAsCsv } from './skills/save-sheet-as-csv';
const csvPath = await saveSheetAsCsv('abc123');
```

这与 [Skills](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview) 的概念密切相关，Skills 是由可复用的指令、脚本和资源组成的文件夹，用于提升模型在专门任务上的表现。在这些保存的函数中加入一个 SKILL.md 文件，就构成了一个结构化的技能，模型可以引用和使用它。随着时间推移，这让你的 Agent 能够构建一个更高层次能力的工具箱，不断演进它高效工作所需的脚手架。

需要注意的是，代码执行本身也带来了复杂性。运行 Agent 生成的代码需要一个安全的执行环境，具备适当的[沙箱隔离](https://www.anthropic.com/engineering/claude-code-sandboxing)、资源限制和监控。这些基础设施要求带来了直接工具调用所没有的运维开销和安全考量。代码执行的好处——降低 Token 成本、降低延迟、改善工具组合——应该与这些实现成本进行权衡。

## 总结

MCP 为 Agent 连接众多工具和系统提供了一个基础协议。然而，一旦连接的服务器过多，工具定义和结果就可能消耗过多 Token，降低 Agent 的效率。

尽管这里的许多问题看起来很新——上下文管理、工具组合、状态持久化——但软件工程中已经有已知的解决方案。代码执行把这些成熟的模式应用到 Agent 上，让它们能够使用熟悉的编程结构，更高效地与 MCP 服务器交互。如果你实现了这种方法，我们鼓励你与 [MCP 社区](https://modelcontextprotocol.io/community/communication)分享你的发现。

## 致谢

本文由 Adam Jones 和 Conor Kelly 撰写。感谢 Jeremy Fox、Jerome Swannack、Stuart Ritchie、Molly Vorwerck、Matt Samuels 和 Maggie Vo 对本文草稿提供的反馈。
