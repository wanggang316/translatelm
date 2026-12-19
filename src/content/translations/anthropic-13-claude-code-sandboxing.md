---
title: "超越权限提示：让 Claude Code 更安全、更自主"
originalTitle: "Beyond permission prompts: making Claude Code more secure and autonomous"
date: 2025-10-20
originalUrl: https://www.anthropic.com/research/claude-code-sandboxing
author: David Dworken, Oliver Weller-Davies
source: Anthropic
lang: zh
tags: ["Claude Code", "Sandbox", "安全"]
---

在 [Claude Code](https://www.claude.com/product/claude-code) 中，Claude 与你一起编写、测试和调试代码，浏览你的代码库、编辑多个文件，并运行命令来验证自己的工作。让 Claude 对你的代码库和文件拥有如此大的访问权限可能会带来风险，尤其是在提示注入的情况下。

为了帮助解决这个问题，我们在 Claude Code 中引入了两项基于沙箱（sandboxing）构建的新功能，它们都旨在为开发者提供一个更安全的工作场所，同时让 Claude 能够更自主地运行，并减少权限提示。在我们的内部使用中，我们发现沙箱可以安全地将权限提示减少 84%。通过划定 Claude 可以在其中自由工作的明确边界，它们提升了安全性和自主性。

## 保障 Claude Code 用户的安全

Claude Code 采用基于权限的模型：默认情况下它是只读的，这意味着它在进行修改或运行任何命令之前都会请求许可。对此有一些例外：我们会自动允许 echo 或 cat 这类安全命令，但大多数操作仍然需要明确批准。

不断点击“批准”会拖慢开发周期，并可能导致“批准疲劳”（approval fatigue），用户可能不再仔细留意自己批准的内容，进而使开发变得不那么安全。

为了解决这个问题，我们为 Claude Code 推出了沙箱。

## 沙箱：一种更安全、更自主的方法

沙箱创建了预先定义的边界，Claude 可以在其中更自由地工作，而不必为每个操作请求许可。启用沙箱后，你会看到权限提示大幅减少，同时安全性得到提升。

我们的沙箱方案建立在操作系统级功能之上，用以实现两道边界：

1. **文件系统隔离**，确保 Claude 只能访问或修改特定的目录。这对于防止受到提示注入的 Claude 修改敏感的系统文件尤为重要。
2. **网络隔离**，确保 Claude 只能连接到经过批准的服务器。这可以防止受到提示注入的 Claude 泄露敏感信息或下载恶意软件。

值得注意的是，有效的沙箱需要*同时*具备文件系统隔离和网络隔离。没有网络隔离，被攻陷的 Agent 可能会窃取 SSH 密钥等敏感文件；没有文件系统隔离，被攻陷的 Agent 可以轻易逃出沙箱并获得网络访问权限。正是通过同时使用这两种技术，我们才能为 Claude Code 用户提供更安全、更快速的 Agent 体验。

### Claude Code 中的两项新沙箱功能

#### 沙箱化 bash 工具：无需权限提示的安全 bash 执行

我们正在推出[一个新的沙箱运行时](https://docs.claude.com/en/docs/claude-code/sandboxing)，目前以研究预览的形式处于 beta 阶段。它让你可以精确定义 Agent 能够访问哪些目录和网络主机，而无需承担启动和管理容器的开销。它可以用来对任意进程、Agent 和 MCP 服务器进行沙箱化。它还以[开源研究预览](https://github.com/anthropic-experimental/sandbox-runtime)的形式提供。

在 Claude Code 中，我们使用这个运行时来对 bash 工具进行沙箱化，让 Claude 能够在你设定的限制范围内运行命令。在这个安全的沙箱内部，Claude 可以更自主地运行，并在没有权限提示的情况下安全地执行命令。如果 Claude 试图访问沙箱*之外*的内容，你会立即收到通知，并可以选择是否允许。

我们在操作系统级原语之上构建了这一功能，例如 [Linux bubblewrap](https://github.com/containers/bubblewrap) 和 MacOS seatbelt，以便在操作系统层面强制执行这些限制。它们不仅覆盖 Claude Code 的直接交互，还覆盖由命令派生出的任何脚本、程序或子进程。如上所述，这个沙箱同时强制执行：

1. **文件系统隔离，**允许对当前工作目录进行读写访问，但阻止修改该目录之外的任何文件。
2. **网络隔离，**只允许通过一个连接到沙箱外部代理服务器的 unix domain socket 访问互联网。这个代理服务器负责强制执行进程可以连接的域名限制，并处理用户对新请求域名的确认。如果你希望进一步提升安全性，我们还支持自定义这个代理，以对出站流量强制执行任意规则。

这两个组成部分都可以配置：你可以轻松选择允许或禁止特定的文件路径或域名。

![这张图展示了 Claude Code 中的沙箱是如何工作的。](https://assets.claude.com/0d1c612947c798aef48e6ab4beb7e8544da9d41a.png?w=2560&q=70&fm=webp&fit=max)

Claude Code 的沙箱架构通过文件系统和网络控制来隔离代码执行，自动允许安全操作、阻止恶意操作，并仅在需要时请求许可。

沙箱确保即使提示注入成功，也会被完全隔离，无法影响用户的整体安全。这样，被攻陷的 Claude Code 就无法窃取你的 SSH 密钥，也无法向攻击者的服务器回传信息。

要开始使用此功能，请在 Claude Code 中运行 /sandbox，并查看有关我们安全模型的[更多技术细节](https://docs.claude.com/en/docs/claude-code/sandboxing)。

为了让其他团队更容易构建更安全的 Agent，我们已将这项功能[开源](https://github.com/anthropic-experimental/sandbox-runtime)。我们相信，其他团队也应该考虑为自己的 Agent 采用这项技术，以提升其 Agent 的安全状况。

#### 网页版 Claude Code：在云端安全地运行 Claude Code

今天，我们还发布了[网页版 Claude Code](https://docs.claude.com/en/docs/claude-code/claude-code-on-the-web)，让用户能够在云端一个隔离的沙箱中运行 Claude Code。网页版 Claude Code 在一个隔离的沙箱中执行每个 Claude Code 会话，在其中它可以以安全可靠的方式完全访问自己的服务器。我们设计这个沙箱，是为了确保敏感凭证（例如 git 凭证或签名密钥）永远不会和 Claude Code 一起处于沙箱内部。这样，即使沙箱中运行的代码被攻陷，用户也能免受进一步的损害。

网页版 Claude Code 使用一个自定义代理服务，透明地处理所有 git 交互。在沙箱内部，git 客户端使用一个专门构建的、限定范围的凭证向该服务进行认证。代理会验证这个凭证以及 git 交互的内容（例如确保它只推送到已配置的分支），然后在将请求发送到 GitHub 之前附上正确的认证 token。

![这张图展示了网页版 Claude Code 如何使用自定义代理来处理所有 git 交互。](https://assets.claude.com/e8f66bcf73d9d23cae67e67776b2d31373c13050.png?w=2560&q=70&fm=webp&fit=max)

Claude Code 的 Git 集成会将命令路由到一个安全代理，由该代理验证认证 token、分支名称和仓库目标——从而在防止未经授权的推送的同时，实现安全的版本控制工作流。

## 开始使用

我们新的沙箱化 bash 工具和网页版 Claude Code，为使用 Claude 进行工程工作的开发者在安全性和生产力两方面都带来了显著提升。

要开始使用这些工具：

1. 在 Claude 中运行 `/sandbox`，并查看[我们的文档](https://docs.claude.com/en/docs/claude-code/sandboxing)，了解如何配置这个沙箱。
2. 前往 [claude.com/code](http://claude.ai/code) 试用网页版 Claude Code。

或者，如果你正在构建自己的 Agent，请查看我们[开源的沙箱代码](https://github.com/anthropic-experimental/sandbox-runtime)，并考虑将其集成到你的工作中。我们期待看到你构建出的成果。

要了解有关网页版 Claude Code 的更多信息，请查看我们的[发布博客文章](https://www.anthropic.com/news/claude-code-on-the-web)。

## 致谢

### 贡献者

本文由 David Dworken 和 Oliver Weller-Davies 撰写，Meaghan Choi、Catherine Wu、Molly Vorwerck、Alex Isken、Kier Bradwell 和 Kevin Garcia 亦有贡献。
