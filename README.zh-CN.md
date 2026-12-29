# <img src="assets/icon.png" width="40" alt=""> 橡果签 · PromptAcorn

[English](README.md) · **简体中文** · [一句话安装](#一句话安装) · [26 秒演示](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-demo-zh-CN.mp4)

**只记得「别猜负责人」这几个字，也能找回整条提示词。**

开会、写稿或写代码时，按 Windows 版默认的全局快捷键 **Ctrl + Alt + Space** 记下半句话。哪怕后来改过标题、重写过提示词，搜最初的原话也能从本地库找回选定的版本。

<a href="https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-demo-zh-CN.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/settings-zh-CN.png">
    <img src="docs/media/demo-zh-CN.gif" width="1008" alt="点击观看演示。将快捷键改为 Ctrl + Alt + K，在 Ollama 中选择 qwen3:8b，把随手记下的会议提示词改成可复用的模板。">
  </picture>
</a>

*点击动图查看 v1.0.2 视频。演示由脚本操作，使用虚构的会议记录，模型列表和回复均为模拟内容。[查看真实模型评测](docs/ai.md)*

## 一句话安装

适用于 Windows x64。把下方一行发给能使用本机 PowerShell 的助手安装便携 ZIP 版。两个版本均未签名。

```text
请按 https://github.com/wind127/prompt-acorn/blob/main/INSTALL.md 校验并安装 ZIP 版，保留已有数据，确认橡果签能打开。
```

**[下载 Windows x64 单文件 EXE · v1.0.3](https://github.com/wind127/prompt-acorn/releases/download/v1.0.3/PromptAcorn-v1.0.3-win-x64-fast.exe)** · [EXE 校验值](https://github.com/wind127/prompt-acorn/releases/download/v1.0.3/PromptAcorn-v1.0.3-win-x64-fast.exe.sha256) · [便携版 ZIP](https://github.com/wind127/prompt-acorn/releases/download/v1.0.3/PromptAcorn-v1.0.3-win-x64.zip) · [ZIP 校验值](https://github.com/wind127/prompt-acorn/releases/download/v1.0.3/SHA256SUMS.txt)

**也可以直接运行单文件版。** [核对 EXE 的校验值](INSTALL.md#直接运行单文件-exe)后双击打开。升级前先从托盘退出旧版，两种版本共用一个资料库。[离线安装 ZIP 版](INSTALL.md#手动安装-zip-版)。

**不用账号或密钥，先试一次。** 按当前的「随手记」快捷键。默认是 **Ctrl + Alt + Space**，如果跟着演示改了键，就按 **Ctrl + Alt + K**。保存「别猜负责人」，回到资料库搜索「负责人」。也可以[暂存 Codex 刚补全的提示词](#暂存-codex-补全的提示词)。

**切换界面语言。** 在「设置 → 语言」里选「简体中文」或「English」，点「保存设置」。主窗口、「随手记」和托盘菜单会立即切换，版本历史里的日期格式也会跟着变。切换时，写到一半的草稿和已填的变量值都会保留。下次打开橡果签，界面会沿用你选的语言。

## 暂存 Codex 补全的提示词

你还在排查导出失败的原因，Codex 已经在输入框里补全了下一条提示词。你想等问题修好后再发。

> 给导出功能补测试，覆盖空表、中文文件名和同名文件。

<a href="docs/media/codex-zh-CN.gif">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/codex-zh-CN.png">
    <img src="docs/media/codex-zh-CN.gif" width="1008" alt="剪切 Codex 补全的提示词，粘贴到橡果签「随手记」并保存。稍后搜「中文文件名」，复制提示词并粘回 Codex。">
  </picture>
</a>

*这段 16 秒的动图使用 Codex 输入框示意图和橡果签 v1.0.2 实际界面。演示用的是「随手记」默认快捷键，改过的话请用自己设置的组合键。*

1. **先剪切。** 接受补全后，在 Codex 输入框里按 `Ctrl + A` 全选，再按 `Ctrl + X` 剪切。
2. **存入收件箱。** 橡果签运行时，按 `Ctrl + Alt + Space` 打开「随手记」，按 `Ctrl + V` 粘贴，再按 `Ctrl + Enter` 保存。
3. **修好后再用。** 打开橡果签的「收件箱」，按 `Ctrl + K` 搜「中文文件名」。选中这条记录，点「复制提示词」，再粘回 Codex 输入框。

## 下周开会，再用一次

1. **先记下来。** 橡果签运行时，按 `Ctrl + Alt + Space`，写下「把会议记录变成待办，别猜负责人」。按 `Ctrl + Enter` 存入收件箱，不用想标题、选分组。
2. **有空再打磨。** 点「优化」，在左侧选中并锁定「别猜负责人」。可以自己改，也可以让 AI 把会议记录变成 `{{会议记录}}`。用同一段材料试跑两版，看看有没有把提建议的人误当成负责人，再决定用哪版。
3. **换份材料就能复用。** 下周按 `Ctrl + K` 搜索「别猜」，或搜索新版已经删掉的「变成待办」。填入本次记录，点「复制提示词」。新材料只用于本次复制，模板保留原样。

[![在橡果签中搜索「别猜」，从原话找到会后行动清单，在下方填入新一周的会议记录。](docs/media/chinese.png)](docs/media/chinese.png)

点铅笔修改标题、分组和标签。输入新组名就能创建分组，清空则回到收件箱。常用的条目可以加星。点时钟图标查看历史，恢复旧版时也会保留刚才的版本。

## 需要 AI 时再连接

在[设置](docs/media/settings-zh-CN.png)里选好快捷键，再选 Ollama，服务地址会自动填好。点「获取模型」，选好模型并保存。用「随手记」记下提示词，下次开会换份记录就能复用。

在「设置」里可以直接选全局快捷键，也可以选「自定义」组合按键。只想记录和搜索提示词，保留「不使用 AI」即可。

需要打磨提示词时，在「AI 服务」里选择服务，橡果签会自动填好预设地址。

- **本机**　启动 Ollama 或 LM Studio，点「获取模型」，从列表里选一个已安装的对话模型。
- **云端**　选择 OpenAI、DeepSeek 或通义千问（北京），粘贴 API 密钥，再确认预填的模型或另选一个。
- **自定义**　填写兼容 OpenAI Chat Completions 的接口地址。远程地址须使用 HTTPS。服务不提供模型列表时，可以手动填写模型名称。

点「保存设置」生效。打开设置不会联网。「获取模型」只向所选服务查询列表，不发送提示词。更换地址后，原密钥不会用于新地址。

「生成建议」会发送当前正文、锁定的原话和优化目标。「试跑两版」会分两次发送填入样例的提示词，发送前可展开预览。服务商可能收费。AI 改写仍是实验功能，采用前请核对人名、数字和例外条件。

## 资料存在哪里

- 记录、编辑、搜索、历史版本和复制均可离线使用。应用不监听剪贴板。关闭主窗口后可继续使用快捷键，彻底退出请在系统托盘选择「退出」。
- 提示词以可读取的 SQLite 数据保存在 `%APPDATA%\PromptAcorn`。模型设置使用 Electron 调用 Windows 的加密存储。请妥善保管系统账号和备份。
- 「导入与导出」提供完整 JSON 备份和方便阅读的 Markdown，两者都不含 AI 设置。JSON 导入上限为 256 MiB，跳过相同条目，冲突条目分别保留。更大的资料库请退出程序后备份整个数据目录。升级时先退出旧版，再打开新版 EXE 或将新版 ZIP 解压到新目录。
- 当前验证平台为 Windows x64，暂不提供云同步。

## 评测与源码

[安装与升级](INSTALL.md#安装橡果签) · [验收记录](docs/verification.md) · [检索评测](docs/search.md) · [快捷记录评测](docs/hotkey.md) · [AI 盲评](docs/ai.md) · [从源码构建](docs/development.md) · [MIT 许可](LICENSE)

![privacy](https://img.shields.io/badge/privacy-local--first-007f72?style=flat-square) ![platform](https://img.shields.io/badge/platform-Windows%20x64%20%7C%20SQLite-3265bc?style=flat-square) [![release](https://img.shields.io/badge/release-v1.0.3-2b7a4b?style=flat-square)](https://github.com/wind127/prompt-acorn/releases/tag/v1.0.3) [![license](https://img.shields.io/badge/license-MIT-536579?style=flat-square)](LICENSE)
