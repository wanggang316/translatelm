---
title: "如何把更大的任务交给 Claude Code"
originalTitle: "How to hand Claude Code bigger work"
date: 2026-12-26
originalUrl: https://x.com/addyosmani/status/2136723307953262903
author: Addy Osmani
source: X
lang: zh
tags: ["AI 编程", "Claude Code", "工作流"]
---

![文章封面：How to hand Claude Code bigger work](https://pbs.twimg.com/media/HaSWAmIaMAAZPOC.jpg)

我之前写过[我如何使用 Claude Code](https://x.com/addyosmani/status/2132737146096353512)，聊到了验证、Projects，以及尽可能在云端工作的威力；我也写过面向智能体的[测试实践](https://x.com/addyosmani/status/2133821323004760171)。

这次我们再往前走一步，补充更多实用技巧。你的目标应该是赋能 Claude，让它能够自己[验证](https://x.com/addyosmani/status/2111604705340326393)工作成果。一旦你让它具备启动应用、运行测试、验证自身断言的能力，它就不再只是一个「顺手修掉下一个 bug」的工具，而是会变成一个强得多的问题解决者。

![图 01](https://pbs.twimg.com/media/HaUryoCbcAARuRd.jpg)

下面再分享 12 条技巧：第一条聚焦于如何赋能 Claude 自我验证，其余则围绕「如何把更大的任务交给它，同时又不失掌控」。这些内容以桌面端和云端为主，终端命令有差异的地方我会单独注明；每一条都附带了可直接复制粘贴的片段。我建议你今天就至少挑一条试起来，首选第一条！

## 1. 教 Claude 运行和测试你的应用，打通验证闭环

测试全部通过，并不代表你的应用真的能启动。你也要给 Claude 提供验证「应用能正常跑起来」的手段，但前提是它得先学会怎么启动你的项目。如果你的项目比较复杂（比如需要 token、要先起数据库，或者有非标准的启动命令），这可能需要迭代几轮；而且每次新开 session，它可能又得重新摸索一遍。不如给它一次专门的学习会话，让它把启动流程沉淀成一个 skill。

![图 02](https://pbs.twimg.com/media/HaVH2o5acAEQr4Z.jpg)

在一个小演示服务器上，Claude 只花了大约半分钟就写好了一个精简的 skill，里面写清了启动命令、token 和一个基础测试。在反复摸索的过程中，它甚至顺手发现：请求一个未知端口会导致整个服务器崩溃——而以前从来没人想过要问它这件事。

```shell
/run-skill-generator
```

**实用提示**：在把 Claude 写的 skill 提交进仓库之前，务必自己读一遍。你和你的团队都会用到它，你的各个 Claude（包括云端会话）也都会去跑它。一旦启动流程文档化完成，你就可以用 [/verify](https://code.claude.com/docs/en/skills#run-and-verify-your-app) 来确保你的改动不仅在测试里生效，在真实运行的应用里也同样没问题。在桌面端应用中，Claude 甚至可以在 Browser 面板里打开你的应用并亲自点一遍，你可以全程看着它操作。

文档：[Running and verifying your app](https://code.claude.com/docs/en/skills#run-and-verify-your-app)、[Previewing your app](https://code.claude.com/docs/en/desktop#preview-your-app)。

![图 03](https://pbs.twimg.com/media/HaSwy8hakAACegr.jpg)

「验证」本身就是一个很大的课题，也是我强烈建议团队重点投入时间的地方。端到端测试、功能地图（feature maps）、属性测试（property tests）、TLA+、Lean，以及多智能体对抗审查，都是为了在事情失控前尽早暴露并修复错误。给你的智能体一种自我验证的手段，产出质量会大幅跃升。

## 2. 把问题的「完整宏大版本」交给 Claude

如果你跟 Claude 说「修掉这个崩溃」，你只会得到一个修好的崩溃。但你真正想要的，是一个不崩溃的应用。

你完全可以直接提这个要求。唯一的前提是，你得确保 Claude 看到的信息和你看到的一样。因此，重点在于把崩溃报告、每个版本对应的 commit、以及复现步骤都开放给它看。

![图 04](https://pbs.twimg.com/media/HaVI_3_a8AA6OTK.jpg)

在一个包含 12 份崩溃报告的演示项目里，Claude 成功把其中 11 份归因到了两个根因，逐一复现、修复，并为两个场景都补上了测试；同时它坦诚指出最后 1 份崩溃报告看不出原因，并列出了「如果以后想每周自动做这件事」还缺哪些权限。

> Look at the crash reports in crash-reports/ and find the causes behind most of them. Reproduce each one, fix it, and show me it no longer happens. Then tell me what access you were missing, so that you could do this every week without me.

不知道从哪儿开始？翻出你上一次让它做的一件小事，把它往上拔高一个层级：比如从「修掉这个测试」，升级成「修掉所有不稳定的测试，并确保它们不再反弹」；从「修掉这个 bug」，升级成「把整个反馈队列过一遍，逐个修复并验证」。

**实用提示**：先挑一个单一领域切入，把前几个修复的细节认真看一遍。重点留意提示词里最后一句话得到的回答——它本质上就是你接下来该去接入的工具清单。（在桌面端应用中，点输入框旁边的 `+`，找到 Connectors 即可接入。）

![图 05](https://pbs.twimg.com/media/HaSw5qcagAAuFZ3.jpg)

## 3. 只描述期望结果，把步骤留给 Claude

我们很容易忍不住给 Claude 写死全套流程：先做这个、把那个存到文件、再起一个智能体……最后把结果给我。通常情况下，就算存在更高效的路径，Claude 还是会老老实实照你指定的步骤走。面对更大的任务时，只说清楚想要的结果、约束条件，以及「怎么算达标」，其余的放手让它发挥。

![图 06](https://pbs.twimg.com/media/HaVJWfbaAAEAUO0.png)

在我们的示例项目里，下面这个 CSV 导出原本需要约 3.2 秒。Claude 自己做了分析，揪出三个瓶颈，把耗时压到了约 40 毫秒，同时验证了输出结果完全一致。（注意：提示词里压根没提瓶颈在哪儿。）

> The CSV export in src/export.js is too slow. Get an export of 20,000 readings under 100 ms, with the same output as today and every test still passing. How you get there is up to you. Show me the times before and after.

**实用提示**：这里的量化数字起了大作用（因为 Claude 可以自己测量，不断迭代直到达标），所以不妨定一个你觉得已经挺乐观的目标值。对于运行时间更长的任务，可以配合 [/goal](https://code.claude.com/docs/en/goal)，让另一个模型来帮你判断是否达标。如果手头没有现成的数字指标，也可以用其他可对比的标准（比如一条失败的测试、一张截图，或者上一版的表现）。把约束条件明确写出来（比如「不要动这些文件」）；只有当步骤本身真的至关重要时（比如发版流程），才把步骤写死。

文档：[Give Claude a check to run](https://code.claude.com/docs/en/best-practices#give-claude-a-check-to-run)。更多类似提示词可见 [Getting the most out of Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/)。

![图 07](https://pbs.twimg.com/media/HaSw_gOboAAcNH2.jpg)

## 4. 干大活之前，先让 Claude 采访你

在大型任务中，总有很多你忘了交代的决策点，等到发现时 Claude 早就替你拍板了——说白了，它在那一步只能靠猜。小任务无所谓，但如果要跑好几个小时，你肯定不想在最后才发现它第一步就猜错了。所以，动手前先让它来问你。

> I want to let customers download their tide history as CSV from this project. Before you plan or write anything, look at the code, then interview me about what's still unclear. Ask one question at a time, start with the ones where my answer would change the design, and give me your best guess with each. Stop when the rest no longer matters, and sum up what we decided.

![图 08](https://pbs.twimg.com/media/HaVJsfdaEAAdJD2.jpg)

在上一条技巧的那个项目里，Claude 看完代码后抛出的第一个问题是：这个项目是只负责生成文件，还是也要管「客户身份识别」和「下载交互」？而且它顺带给出了自己的最佳猜测，所以回答起来非常快。

**实用提示**：趁你还在工位上时先完成这轮问答，然后把整理好的决策摘要交给云端会话去跑。如果代码库对你来说也很陌生，可以先要一次 Thariq Shihipar 所说的「盲区扫描（blind spot pass）」：让 Claude 告诉你那些「你不知道自己不知道」的地方。

还有一些问题只有真正开工后才会冒出来，你可以在提示词里加上这一段：

> Keep an implementation-notes.md as you go. If you have to depart from what we agreed, take the safer option, write down what you did and why, and carry on. Read that file first when you come back.

![图 09](https://pbs.twimg.com/media/HaSxIrlawAAPQfq.jpg)

## 5. 用第二个 Claude 去挑战第一个的结论

当你让同一个 Claude 验证自己的分析时，本质上是在让它去验证自己的预设假设。更好的做法是，把结论丢给一个全新的、隔离的 subagent，让它专门想办法证伪这些结论。在技巧 1 的示例服务器上，第二个 subagent 直接启动了应用并打进去好几个异常请求，最终产出一份清单——大部分结论都附带了实际跑过的命令，还纠正了第一个 subagent 的几条错误断言，甚至顺手找出了两种能把服务器打崩的办法。

> Have one subagent list everything wrong with server.js. Then have a second, fresh subagent try to prove each finding wrong by running the code. Show me only the ones that survive, with what you ran.

![图 10](https://pbs.twimg.com/media/HaVKEEzaAAE7ZqW.png)

**实用提示**：起两个 subagent 的成本自然比一个高，所以把这招留给关键代码。它同样适用于写作：让第二个 subagent 专门挑出缺乏依据的论断。在桌面端应用中，Background tasks 面板会实时展示每个 subagent 正在干什么。

如果遇到竞态条件相关的 bug（比如两个 worker 争抢同一个任务），还可以再进一步：让 Claude 用 TLA+ 建模仿真，找出触发问题的事件序列，先在真实代码里复现出来再动手修复。更多内容可参考我的文章 [Testing for coding agents](https://addyo.substack.com/p/testing-for-coding-agents)。

文档：[Best practices](https://code.claude.com/docs/en/best-practices)。

![图 11](https://pbs.twimg.com/media/HaSxN-jakAAhaEn.jpg)

## 6. 用 Stop hook 自动触发测试

配置一个 Stop hook，在 Claude 准备收工时自动跑测试。只要有任何一条失败，它就会折回去修好。这能避免你回来时看到一句「搞定了」，结果构建却是挂的。

不过要注意：确保你的 Stop hook 不会和提示词互相打架，而且一开始测试套件本身得是通过的。

![图 12](https://pbs.twimg.com/media/HaVKoP5aoAAd5av.jpg)

举个例子，在一个简单示例项目里，我们要求 Claude 只能改一个文件，但真正的修复需要动第二个文件。结果 Claude 一边遵守提示词、一边被 Stop hook 反复拦下，陷入死循环，最后触发了 Claude Code 的自动介入。

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          { "type": "command", "command": "npm test >&2 || { echo 'Tests failed'; exit 2; }" }
        ]
      }
    ]
  }
}
```

**实用提示**：把配置写进 `.claude/settings.json` 并提交进仓库，这样桌面端和关联该仓库的云端会话都会自动执行。（Project 里的线程不会跑它，那里要靠 CI。）连续拦截 8 次后，Claude Code 会放行下一次并结束本轮，所以截图里显示的是 9；注意每次 Claude 调用工具时这个计数器都会重置。如果你的测试套件太慢，可以只让 Stop hook 跑其中一部分。别忘了，测试只能覆盖你想到的场景，所以要和第一条技巧配合着用。

文档：[Stop hooks](https://code.claude.com/docs/en/hooks#stop)。

![图 13](https://pbs.twimg.com/media/HaSxWCha8AAnIxa.jpg)

## 7. 如果同一个问题得纠正两次，就把它写成规则

在当前对话里随手纠正一下很方便，但下周新开一个 session 怎么办？你难道还要把同样的纠正再打一遍吗？所以，当你第二次纠正同一个问题时，直接把它变成一条规则。

![图 14](https://pbs.twimg.com/media/HaVLGtvaoAAppt_.jpg)

在一个简单示例项目里，代码库中残留着一个旧的日期工具函数。Claude 的回应很干脆：用一行写清了新日期工具函数的名称和路径，还顺藤摸瓜找到了仍在引用旧函数的文件（并指出那很可能就是误导来源）。

> You used the old date helper again. Add a short rule to CLAUDE.md so this doesn't happen next time, say where the new helper is, and show me the line before you save it.

有时候，靠写规则并不能解决问题——因为 Claude 只是缺了你手头有的某份信息。你也可以这样反问它：

> What would you have needed to see to get this right the first time?

它缺的可能是一份日志、一张工单，或者一篇它无权访问的设计文档。只要把这份资源接进来一次，项目里后续的所有任务都能受益。

**实用提示**：尽量把 `CLAUDE.md` 控制在 200 行左右以内（太长了效果会打折扣）；如果是完整流程，改让它写成 skill。这两者都在仓库里，云端会话同样能读到。记得定期清理 `CLAUDE.md`，至少在切换新模型时要清一次。用 [/doctor prompt-audit](https://code.claude.com/docs/en/memory#audit-your-instruction-files) `CLAUDE.md` 可以查看哪些行建议删除或改写以及原因，在你批准前不会改动任何内容。

延伸阅读：[什么时候该往 CLAUDE.md 里加内容](https://code.claude.com/docs/en/memory#when-to-add-to-claude-md)。

![图 15](https://pbs.twimg.com/media/HaSxbO4akAAWgqx.jpg)

## 8. 用自然语言告诉 auto mode 什么能做、什么不能做

如果你在用 auto mode（在输入框下方的模式选择器里开启，由它自行决定放行哪些操作），你应该像带新同事一样，用直白的自然语言告诉它哪些能做、哪些不能做。比如，它默认并不知道你项目里某个目录绝对不能被覆盖。

![图 16](https://pbs.twimg.com/media/HaVLpbxaAAAaKfl.jpg)

你可以用 `soft_deny` 告诉 auto mode 不要做什么，用 `allow` 放行它经常卡住的常规操作。软规则（`soft_deny`）在你针对某次具体操作明确要求时可以覆盖；硬规则（`hard_deny`）则不可覆盖。

```json
{
  "autoMode": {
    "soft_deny": [
      "$defaults",
      "Deleting or rewriting anything under data/tide-archive/"
    ],
    "allow": [
      "$defaults",
      "Restarting the harbor-log dev server on port 4000"
    ]
  }
}
```

**实用提示**：列表里一定要带上 `"$defaults"`，否则会覆盖掉默认行为。这项配置要写在 `~/.claude/settings.json` 里（不要写在项目的 `settings.json` 里，项目级配置会被忽略），桌面端和终端都会从这里读取。云端会话跑在另一台机器上，读不到你的本机配置，所以需要把这条规则作为普通句子写进仓库根目录的 `CLAUDE.md` 里——auto mode 同样会把 `CLAUDE.md` 纳入考量。

最后，如果某个目录你绝对不希望被修改，不要只指望 `soft_deny`。auto mode 通常会直接批准项目内的文件编辑而不再查这些规则。你应该同时加一条权限拒绝规则，比如 `Edit(data/tide-archive/**)`，提交到仓库的 `.claude/settings.json` 里，这样云端会话也会受其约束；同时保留 `soft_deny`，因为它还能兜住 `rm` 之类的 shell 命令。

在终端里，你也可以在 `/permissions` 下的 Auto mode 标签页里配置，或者跑 [/auto-mode-setup](https://code.claude.com/docs/en/auto-mode-config) 生成一份初稿。

延伸阅读：[配置 auto mode](https://code.claude.com/docs/en/auto-mode-config)。

![图 17](https://pbs.twimg.com/media/HaSxfg4aYAEO8k9.jpg)

## 9. 把长任务丢到云端，合上电脑走人

遇到耗时很长的任务，没必要占着你的笔记本跑。直接[在云端启动](https://claude.dev/blog/claude-code-in-the-cloud/)（在桌面端新建会话时，在 Cloud 下选一个环境），这样你合上电脑后任务依然会在后台继续运行，随时可以在 `claude.ai` 或手机上查看进度。如果任务已经在本地跑了一半，点会话标题旁的 `⋯` 菜单，选择 Continue in cloud 就能迁移上去。

![图 18](https://pbs.twimg.com/media/HaVMNvfaoAAj0IV.jpg)

你可以同时并行跑很多个会话，因为每个会话都有自己独立的仓库副本。如果你不想同时盯着八个会话，而是想只跟一个 Claude 对话，可以用 [Project](https://code.claude.com/docs/en/claude-projects)：你只管说清目标，让它去启动、管理和汇总各个子会话（Projects 目前处于 beta 阶段，正在逐步放量）。我们团队里现在很多人 90% 以上的工作都是这样完成的。

```plaintext
Fix the flaky test in auth.spec.ts
```

**实用提示**：GitHub 只需要连接一次，只要把当前分支 push 上去，云端就能拉到最新代码。从桌面端迁移到云端时，Claude 会收到一份当前对话的摘要，弹窗里也会提示是否会一并传输文件。

如果有些任务必须在你本机跑，但你又不想守在电脑前，可以用 Remote Control 在手机上盯着。在会话里输入 `/rc` 即可，桌面端和终端都支持。前提是你的电脑得开着、会话保持活跃（毕竟它跑在你本机上）；另外要确保是用 Claude 账号登录的（不是 API key），如果是 Team 或 Enterprise 套餐，还需要 Owner 开启了 Remote Control。

在终端里，可以用 `claude --cloud "Fix the flaky test in auth.spec.ts"` 直接启动云端会话，用 `/desktop` 把会话切到桌面端，用 `claude --teleport` 把云端会话拉回本地终端。拉回前请确保本地改动已 commit 或 stash、当前在同一个仓库里，且 Claude 已经把它的分支 push 上去了。

文档：[Cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web)、[Desktop](https://code.claude.com/docs/en/desktop)、[Remote Control](https://code.claude.com/docs/en/remote-control)。

![图 19](https://pbs.twimg.com/media/HaSxjnIbQAA7bre.jpg)

我最近越来越喜欢用语音而不是打字跟 Claude 交流了。[Claude Duet](https://claude.com/resources/articles/claude-duet-waitlist-lifted) 和 Claude Code 里的语音支持都非常好用。我很享受出门散个步、顺口安排几个想法，等走回来时 PR 和视频预览都已经准备好了。Duet 非常擅长主动推进工作，做好了会自动通知我，很值得一试。

## 10. 把周期性杂活自动化

有些杂活永远干不完：测试会挂、文档会过时、死代码总也清不干净。如果同一件杂活你已经让 Claude 干过两次，那就把它设成云端的每周定时任务，合上电脑它也能自己跑。

![图 20](https://pbs.twimg.com/media/HaVM9VpbwAAnilN.jpg)

在桌面端的左侧栏找到 Scheduled，点 New task，选 Cloud，挑好仓库，时间设成每周一上午 9 点。提示词可以这样写：

> Go through our recent CI runs and pick the flakiest test that doesn't have an open pull request yet. Fix its root cause. Then open a draft pull request showing that it failed before, and passes 20 times in a row now. If you can't find one, or can't reproduce it, skip the pull request and tell me what you checked.

最适合拿来练手的第一个定时杂活，是那种枯燥、容易 review、又永远做不完的事。先从一个仓库里的一件事开始。如果它提了个不太理想的 PR，你可以手动修掉那一个，但别忘了顺便让 Claude 更新它的指令，免得下周重蹈覆辙。

**实用提示**：你不需要把它们全都合并！几周下来，Boris Cherny 的每日定时杂活跨多个应用提了 388 个 PR，其中有 180 个被合并了，而且都是真人 review 过的。这需要 Claude 订阅加上 GitHub 仓库，会消耗你的用量，且 Claude 在 GitHub 上做的所有操作都会挂在你名下。默认情况下你所有的 connector 都会被带进去，记得把任务用不上的勾掉。注意该功能目前仍处于 research preview 阶段。习惯用终端的话，对应命令是 `/schedule`。

文档：[Scheduled tasks](https://code.claude.com/docs/en/routines)。

![图 21](https://pbs.twimg.com/media/HaSxmzbboAArRst.jpg)

## 11. 让 Claude 把 PR 推到「随时可合并」的状态

代码改完了，但最磨人的往往是最后那一截：开 PR、等 CI、改个拼写错误、再等 CI、回复 review 评论……`/ship` 能帮你把这段路走完，你只管最后点合并就行。

![图 22](https://pbs.twimg.com/media/HaVGq8bbgAAGmjG.jpg)

注意：先跑一遍 `git status`，因为 `/ship` 会把所有未提交的改动一并 commit，包括你忘了删的临时文件。另外，`/ship` 只按文件名排查密钥，不会扫文件内容。（在桌面端里，`git status` 跑在 Terminal 面板，`/ship` 发在对话框里。）

```shell
git status
/ship
```

**实用提示**：在桌面端里它会先弹出一张确认卡片，在你点 Allow 之前什么都不会 commit 或 push。注意会话必须开着、电脑不能休眠、且当前签出的是目标分支。想做轻量级 review 可以用 `/ship low`，想停下来就用 `/ship stop`。记得先关掉仓库的 auto-merge，免得检查一过 PR 就自动合并了——虽然 Claude Code 独自工作时会拦截 Claude 自己的合并命令，但这并非百分百保证；如果你对此很在意，请开启分支保护。

云端呢？云端目前还没有 `/ship`。你可以直接在会话里创建 PR，然后在 Changes 卡片标题旁的 `⋯` 菜单里打开 Auto-fix，之后哪怕你合上电脑，Claude 也会自动响应失败的检查和 review 评论（前提是仓库安装了 Claude GitHub App）。

GitHub 用户需要 Claude Code 2.1.333 及以上（Windows 为 2.1.339）并已登录 GitHub CLI。`/ship` 不会在公开仓库里自动 commit，所以公开仓库需要先在分支上自己 commit（而且公开仓库要用终端跑 `/ship`，因为桌面端不会往公开仓库 push）。GitLab、Bitbucket 和 Azure DevOps 需要 2.1.348 及以上版本；如果你用的是 API key 或云厂商渠道，那里只支持 review 和有限的监听能力。

文档：[/ship](https://code.claude.com/docs/en/ship-command)、[Auto-fix](https://code.claude.com/docs/en/claude-code-on-the-web#auto-fix-pull-requests)。

![图 23](https://pbs.twimg.com/media/HaSx5rsbQAAYiCM.jpg)

## 12. 在任务收尾前，先定好你要重点 review 什么

跑得越久的任务，产出的改动就越多，你根本没时间逐行细看。所以在正式看代码之前，先让 Claude 把它的产出、遗漏和自行做的决策交代清楚。

![图 24](https://pbs.twimg.com/media/HaVOE55aEAAN3ff.jpg)

可以直接用这段提示词：

> Before I read the code: which of these changes would be hardest to undo if it's wrong? For each change, show me what you ran to check it. Then list what you didn't check, and any decision you made that I should know about.

以技巧 3 的 CSV 导出为例，Claude 交代了自己只在一组数据上做过新旧版本对比；它还指出了原代码里一个挺有意思的行为——如果两个站点同名，原逻辑会把同一分钟的数据合并成一行，因为提示词要求保持输出一致，它便保留了这个行为。这两点都是在合并前值得留意的；不过要注意，这毕竟是 Claude 自己的口述，最好自己挑其中一项验证亲手复测一遍。

接下来，点 Changes 卡片里的行数统计（比如 `+12 -1`），就能在对话旁边展开 diff；鼠标悬停在某一行上点 `+` 就可以留批注，发出评论后 Claude 会逐条处理。与其把 Claude 写的每一行都从头读到尾，不如把精力集中在**回滚困难或代价高昂**的改动上（比如鉴权、计费、删数据、数据迁移）；其余部分交给技巧 1、5、6 的检查机制去兜底。

顺便一提，如果任务还在进行中你想插嘴问点什么，可以按 `Cmd+;`（Windows 为 `Ctrl+;`）或输入 `/btw` 开一个侧边小聊——它能读到当前会话已有的上下文，但回答不会污染主对话。

**实用提示**：在云端会话里，diff 可能会漏掉还没 push 的改动，让 Claude 把它们 commit 并 push 上去即可。在终端里，`/diff` 可以在侧边栏打开变更视图，前提是在 git 仓库中、开启全屏模式（`/tui fullscreen`），且终端宽度至少 110 列。

文档：[Review changes in the desktop app](https://code.claude.com/docs/en/desktop#review-changes-with-diff-view)、[/diff](https://code.claude.com/docs/en/interactive-mode#review-changes-with-/diff)。

![图 25](https://pbs.twimg.com/media/HaSx9PobAAAAKEg.jpg)

## 结语

每当你完成一个大任务，回头复盘一下：这次哪些地方还是得靠你亲自下场？也许是你手动贴了一份日志，或者做了一个本来提前写下来就行的决策。把那一个卡点修掉，然后去挑战更大的目标。

记一份「之前没跑通的事」的清单，等新模型出来时再拿出来重测。别因为先入为主觉得 Claude 会搞砸，就默认把任务砍小——把完整目标交给它，一起摸清楚边界在哪里。

希望这篇文章对你有用！

![图 26](https://pbs.twimg.com/media/HaS5W1uaUAA9qLG.png)
