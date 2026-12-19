---
title: "推出上下文检索"
originalTitle: "Introducing Contextual Retrieval"
date: 2024-09-19
originalUrl: https://www.anthropic.com/research/contextual-retrieval
author: Daniel Ford
source: Anthropic
lang: zh
tags: ["上下文检索", "RAG", "上下文工程"]
---

# 推出上下文检索（Contextual Retrieval）

要让 AI 模型在特定场景中发挥作用，它往往需要访问背景知识。例如，客服聊天机器人需要了解其所服务的具体业务，法律分析机器人则需要了解大量过往案例。

开发者通常使用检索增强生成（RAG）来增强 AI 模型的知识。RAG 是一种从知识库中检索相关信息并将其附加到用户 Prompt 中的方法，能显著提升模型的回答质量。问题在于，传统的 RAG 方案在编码信息时会去除上下文，这常常导致系统无法从知识库中检索到相关信息。

在本文中，我们介绍一种能显著改进 RAG 检索环节的方法。该方法称为"上下文检索"（Contextual Retrieval），使用两种子技术：上下文嵌入（Contextual Embeddings）和上下文 BM25（Contextual BM25）。这种方法可以将检索失败的次数减少 49%，与重排序（reranking）结合使用时，则可减少 67%。这些都是检索准确率上的显著提升，并直接转化为下游任务更好的表现。

你可以使用 Claude 轻松部署自己的上下文检索方案，参见[我们的 cookbook](https://platform.claude.com/cookbook/capabilities-contextual-embeddings-guide)。

### 关于直接使用更长 Prompt 的一点说明

有时最简单的方案就是最好的。如果你的知识库小于 200,000 个 Token（大约 500 页材料），你可以直接把整个知识库放进给模型的 Prompt 中，无需使用 RAG 或类似方法。

几周前，我们为 Claude 发布了 [Prompt 缓存](https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching)，这让这种方法变得明显更快、更具成本效益。开发者现在可以在多次 API 调用之间缓存常用的 Prompt，将延迟降低 2 倍以上，成本最多降低 90%（你可以阅读我们的 [Prompt 缓存 cookbook](https://platform.claude.com/cookbook/misc-prompt-caching) 了解其工作原理）。

然而，随着知识库不断增长，你会需要一种更具可扩展性的方案。这正是上下文检索的用武之地。

## RAG 入门：扩展到更大的知识库

对于无法放入上下文窗口的较大知识库，RAG 是典型的解决方案。RAG 通过以下步骤对知识库进行预处理：

1. 把知识库（文档"语料库"）拆分成较小的文本块，通常每块不超过几百个 Token；
2. 使用嵌入模型把这些文本块转换成编码语义的向量嵌入；
3. 把这些嵌入存储在支持向量数据库中，该数据库支持按语义相似度进行搜索。

在运行时，当用户向模型输入查询时，系统会使用向量数据库，根据与查询的语义相似度找出最相关的文本块。然后，把最相关的文本块加入发送给生成模型的 Prompt 中。

虽然嵌入模型擅长捕捉语义关系，但它们可能会遗漏关键的精确匹配。幸运的是，有一种更早的技术可以在这种情况下提供帮助。BM25（Best Matching 25）是一种排序函数，它使用词法匹配来查找精确的词语或短语匹配。对于包含唯一标识符或技术术语的查询，它尤其有效。

BM25 建立在 TF-IDF（词频-逆文档频率）概念之上。TF-IDF 衡量一个词对某个文档集合中某个文档的重要程度。BM25 在此基础上进行了改进，考虑了文档长度，并对词频应用饱和函数，这有助于防止常见词主导结果。

下面是 BM25 如何在语义嵌入失败的地方取得成功的例子：假设用户在技术支持数据库中查询 "Error code TS-999"。嵌入模型可能会找到关于错误代码的一般性内容，但可能错过与 "TS-999" 的精确匹配。BM25 则会查找这个特定的文本字符串，从而找到相关文档。

RAG 方案可以通过以下步骤结合嵌入和 BM25 技术，更准确地检索出最适用的文本块：

1. 把知识库（文档"语料库"）拆分成较小的文本块，通常每块不超过几百个 Token；
2. 为这些文本块创建 TF-IDF 编码和语义嵌入；
3. 使用 BM25 根据精确匹配找出排名靠前的文本块；
4. 使用嵌入根据语义相似度找出排名靠前的文本块；
5. 使用排名融合（rank fusion）技术合并并去重第 (3) 步和第 (4) 步的结果；
6. 把排名前 K 的文本块加入 Prompt 以生成响应。

通过同时利用 BM25 和嵌入模型，传统 RAG 系统可以在精确的词项匹配与更广泛的语义理解之间取得平衡，提供更全面、更准确的结果。

![一个同时使用嵌入和 BM25（Best Match 25）检索信息的标准检索增强生成（RAG）系统。TF-IDF（词频-逆文档频率）衡量词语的重要性，是 BM25 的基础。](https://assets.claude.com/45603646e979c62349ce27744a940abf30200d57.png?w=2560&q=70&fm=webp&fit=max)

*一个同时使用嵌入和 BM25（Best Match 25）检索信息的标准检索增强生成（RAG）系统。TF-IDF（词频-逆文档频率）衡量词语的重要性，是 BM25 的基础。*

这种方法让你能够以经济高效的方式扩展到庞大的知识库，远远超出单个 Prompt 所能容纳的范围。但这些传统 RAG 系统有一个重大局限：它们常常会破坏上下文。

### 传统 RAG 中的上下文难题

在传统 RAG 中，文档通常会被拆分成较小的文本块，以便高效检索。虽然这种方法在许多应用中效果很好，但当单个文本块缺乏足够的上下文时，就可能出现问题。

例如，假设你的知识库中嵌入了一批财务信息（比如美国 SEC 文件），并且你收到了这样一个问题：*"ACME Corp 在 2023 年第二季度的营收增长是多少？"*

一个相关的文本块可能包含这样的文字：*"该公司营收较上一季度增长了 3%。"* 然而，这个文本块本身并没有说明它指的是哪家公司，也没有说明相关的时间段，这使得检索到正确信息或有效利用这些信息变得困难。

## 推出上下文检索

上下文检索通过在每个文本块被嵌入（"上下文嵌入"）和创建 BM25 索引（"上下文 BM25"）之前，为该文本块前置一段针对该块的解释性上下文，来解决这个问题。

让我们回到 SEC 文件集合的例子。下面是一个文本块可能如何被转换的示例：

```
original_chunk = "The company's revenue grew by 3% over the previous quarter."

contextualized_chunk = "This chunk is from an SEC filing on ACME corp's performance in Q2 2023; the previous quarter's revenue was $314 million. The company's revenue grew by 3% over the previous quarter."
```

值得注意的是，过去也有人提出过其他利用上下文改进检索的方法。其他提议包括：[向文本块添加通用的文档摘要](https://aclanthology.org/W02-0405.pdf)（我们做过实验，收益非常有限）、[假设文档嵌入（hypothetical document embedding）](https://arxiv.org/abs/2212.10496)，以及[基于摘要的索引](https://www.llamaindex.ai/blog/a-new-document-summary-index-for-llm-powered-qa-systems-9a32ece2f9ec)（我们做过评估，表现不佳）。这些方法与本文提出的方法有所不同。

### 实现上下文检索

当然，手动标注知识库中成千上万乃至数百万个文本块，工作量太大了。为了实现上下文检索，我们求助于 Claude。我们编写了一个 Prompt，指示模型利用整篇文档的上下文，为每个文本块提供简洁的、针对该块的上下文说明。我们使用以下 Claude 3 Haiku Prompt 为每个文本块生成上下文：

```
<document> 
{{WHOLE_DOCUMENT}} 
</document> 
Here is the chunk we want to situate within the whole document 
<chunk> 
{{CHUNK_CONTENT}} 
</chunk> 
Please give a short succinct context to situate this chunk within the overall document for the purposes of improving search retrieval of the chunk. Answer only with the succinct context and nothing else.
```

生成的上下文文本通常为 50-100 个 Token，会在文本块被嵌入之前以及创建 BM25 索引之前，前置到该文本块上。

下面是实际的预处理流程：

![上下文检索是一种能提升检索准确率的预处理技术。](https://assets.claude.com/2496e7c6fedd7ffaa043895c23a4089638b0c21b.png?w=2560&q=70&fm=webp&fit=max)

**上下文检索是一种能提升检索准确率的预处理技术。**

如果你有兴趣使用上下文检索，可以从[我们的 cookbook](https://platform.claude.com/cookbook/capabilities-contextual-embeddings-guide) 开始。

### 使用 Prompt 缓存降低上下文检索的成本

得益于上面提到的特殊 Prompt 缓存功能，使用 Claude 可以以低成本实现上下文检索，这是其独特优势。有了 Prompt 缓存，你不需要为每个文本块都传入参考文档。你只需把文档一次性加载到缓存中，然后引用之前缓存的内容即可。假设文本块为 800 个 Token、文档为 8k 个 Token、上下文指令为 50 个 Token、每个文本块生成 100 个 Token 的上下文，**生成上下文增强文本块的一次性成本为每百万文档 Token 1.02 美元**。

#### 方法

我们在多个知识领域（代码库、小说、ArXiv 论文、科学论文）、多种嵌入模型、多种检索策略和多种评估指标上进行了实验。我们在[附录 II](https://assets.anthropic.com/m/1632cded0a125333/original/Contextual-Retrieval-Appendix-2.pdf) 中为每个领域列出了一些我们使用的问题和答案示例。

下图展示了在表现最好的嵌入配置（Gemini Text 004）下、检索前 20 个文本块时，所有知识领域的平均表现。我们使用 1 减去 recall@20 作为评估指标，它衡量的是相关文档未能出现在前 20 个文本块中的比例。你可以在附录中查看完整结果——在我们评估的每一种嵌入来源组合中，上下文化都提升了表现。

#### 性能提升

我们的实验表明：

- **上下文嵌入将前 20 个文本块的检索失败率降低了 35%**（从 5.7% 降至 3.7%）。
- **结合上下文嵌入和上下文 BM25，将前 20 个文本块的检索失败率降低了 49%**（从 5.7% 降至 2.9%）。

![结合上下文嵌入和上下文 BM25，将前 20 个文本块的检索失败率降低了 49%。](https://assets.claude.com/7f8d739e491fe6b3ba0e6a9c74e4083d760b88c9.png?w=2560&q=70&fm=webp&fit=max)

**结合上下文嵌入和上下文 BM25，将前 20 个文本块的检索失败率降低了 49%。**

#### 实现时的注意事项

在实现上下文检索时，有几点需要注意：

1. **文本块边界：** 考虑如何把文档拆分成文本块。文本块大小、文本块边界和文本块重叠的选择都可能影响检索性能<sup>1</sup>。
2. **嵌入模型：** 虽然上下文检索在我们测试的所有嵌入模型上都提升了性能，但有些模型的受益可能比其他模型更大。我们发现 [Gemini](https://ai.google.dev/gemini-api/docs/embeddings) 和 [Voyage](https://www.voyageai.com/) 的嵌入尤其有效。
3. **自定义上下文化 Prompt：** 虽然我们提供的通用 Prompt 效果不错，但针对你的特定领域或用例定制的 Prompt 可能会取得更好的效果（例如，加入一份关键术语表，这些术语可能只在知识库的其他文档中有定义）。
4. **文本块数量：** 向上下文窗口中加入更多文本块，会提高包含相关信息的几率。然而，过多的信息可能会分散模型的注意力，因此这是有限度的。我们尝试了提供 5、10 和 20 个文本块，发现在这些选项中使用 20 个效果最好（对比见附录），但值得针对你的用例进行实验。

**始终运行评估：** 把上下文化后的文本块传给生成环节，并区分哪些是上下文、哪些是文本块本身，可能会改善响应生成的质量。

## 通过重排序进一步提升性能

最后一步，我们可以把上下文检索与另一种技术结合起来，获得更大的性能提升。在传统 RAG 中，AI 系统会搜索其知识库，找出可能相关的信息块。对于大型知识库，这种初始检索往往会返回大量文本块——有时多达数百个——它们的相关性和重要性各不相同。

重排序是一种常用的过滤技术，用于确保只有最相关的文本块被传给模型。重排序能提供更好的响应，并降低成本和延迟，因为模型处理的信息更少。关键步骤如下：

1. 执行初始检索，获取排名靠前的潜在相关文本块（我们使用了前 150 个）；
2. 把排名前 N 的文本块连同用户查询一起传入重排序模型；
3. 使用重排序模型，根据每个文本块与 Prompt 的相关性和重要性为其打分，然后选出排名前 K 的文本块（我们使用了前 20 个）；
4. 把排名前 K 的文本块作为上下文传入模型，生成最终结果。

![结合上下文检索和重排序，最大化检索准确率。](https://assets.claude.com/8f82c6175a64442ceff4334b54fac2ab3436a1d1.png?w=2560&q=70&fm=webp&fit=max)

**结合上下文检索和重排序，最大化检索准确率。**

### 性能提升

市面上有多种重排序模型。我们使用 [Cohere 重排序器](https://cohere.com/rerank)进行了测试。Voyage [也提供重排序器](https://docs.voyageai.com/docs/reranker)，不过我们没有时间测试它。我们的实验表明，在各个领域中，加入重排序步骤都能进一步优化检索。

具体来说，我们发现，经过重排序的上下文嵌入加上下文 BM25，将前 20 个文本块的检索失败率降低了 67%（从 5.7% 降至 1.9%）。

![经过重排序的上下文嵌入加上下文 BM25，将前 20 个文本块的检索失败率降低了 67%。](https://assets.claude.com/93a70cfbb7cca35bb8d86ea0a23bdeeb699e8e58.png?w=2560&q=70&fm=webp&fit=max)

**经过重排序的上下文嵌入加上下文 BM25，将前 20 个文本块的检索失败率降低了 67%。**

#### 成本和延迟方面的考虑

重排序的一个重要考虑因素是它对延迟和成本的影响，尤其是在对大量文本块进行重排序时。由于重排序在运行时增加了一个额外步骤，即使重排序器会并行地为所有文本块打分，也不可避免地会增加少量延迟。在对更多文本块进行重排序以获得更好性能，与对更少文本块进行重排序以获得更低延迟和成本之间，存在固有的取舍。我们建议针对你的具体用例尝试不同的设置，找到合适的平衡点。

## 结论

我们进行了大量测试，比较了上述所有技术的不同组合（嵌入模型、是否使用 BM25、是否使用上下文检索、是否使用重排序器，以及检索的前 K 个结果总数），并覆盖了多种不同类型的数据集。以下是我们的发现总结：

1. 嵌入 + BM25 优于单独使用嵌入；
2. 在我们测试的嵌入中，Voyage 和 Gemini 的效果最好；
3. 向模型传入前 20 个文本块，比只传前 10 个或前 5 个更有效；
4. 为文本块添加上下文能大幅提升检索准确率；
5. 重排序优于不重排序；
6. **所有这些优势可以叠加**：要最大化性能提升，我们可以把（来自 Voyage 或 Gemini 的）上下文嵌入与上下文 BM25 结合，再加上重排序步骤，并把 20 个文本块加入 Prompt。

我们鼓励所有使用知识库的开发者使用[我们的 cookbook](https://platform.claude.com/cookbook/capabilities-contextual-embeddings-guide)，尝试这些方法，解锁新的性能水平。

## 附录 I

下面按数据集、嵌入提供商、是否在嵌入之外使用 BM25、是否使用上下文检索，以及是否使用重排序，列出了 Retrievals @ 20 的结果细分。

Retrievals @ 10 和 @ 5 的细分结果，以及每个数据集的示例问题和答案，请参见[附录 II](https://assets.anthropic.com/m/1632cded0a125333/original/Contextual-Retrieval-Appendix-2.pdf)。

![不同数据集和嵌入提供商下的 1 减去 recall @ 20 结果。](https://assets.claude.com/646a894ec4e6120cade9951a362f685cd2ec89b2.png?w=2560&q=70&fm=webp&fit=max)

**不同数据集和嵌入提供商下的 1 减去 recall @ 20 结果。**

## 致谢

研究和撰写：Daniel Ford。感谢 Orowa Sikder、Gautam Mittal 和 Kenneth Lien 提供的关键反馈，感谢 Samuel Flamini 实现 cookbook，感谢 Lauren Polansky 负责项目协调，感谢 Alex Albert、Susan Payne、Stuart Ritchie 和 Brad Abrams 帮助打磨这篇博文。
