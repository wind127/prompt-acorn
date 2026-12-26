# Install PromptAcorn

**[Download Windows x64 EXE · v1.0.2](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64-fast.exe)** · [EXE SHA-256](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64-fast.exe.sha256) · [Portable ZIP](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64.zip) · [ZIP SHA-256](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/SHA256SUMS.txt)

[Install the ZIP with one prompt](#install-the-zip-with-one-prompt) · [Manual or offline install](#manual-or-offline-install) · [简体中文](#安装橡果签) · [Release notes](https://github.com/wind127/prompt-acorn/releases/tag/v1.0.2)

Both builds are unsigned and share your library in `%APPDATA%\PromptAcorn`. No administrator access, developer tools or AI key required to save a prompt.

## Run the single EXE

Download the EXE and open its [SHA-256 checksum](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64-fast.exe.sha256). Compare all 64 characters with the PowerShell output below. Stop if they differ. Keep Windows protections enabled.

```powershell
Get-FileHash -LiteralPath "$HOME\Downloads\PromptAcorn-v1.0.2-win-x64-fast.exe" -Algorithm SHA256
```

Before upgrading or switching builds, choose **Quit** in the tray. Closing the window only hides the app. After verification, double-click the EXE. It unpacks automatically in a temporary folder that needs about 400 MB of free space. Quitting the app releases those files.

## Install the ZIP with one prompt

**Give this line to a local assistant that can run commands.**

```text
Install and open PromptAcorn using https://github.com/wind127/prompt-acorn/blob/main/INSTALL.md and keep my data.
```

## Instructions for a local assistant

1. Check for Windows x64. Get [scripts/install.ps1](https://github.com/wind127/prompt-acorn/blob/main/scripts/install.ps1) from this repository and review it. From the repository root, run the following in PowerShell as the current user. If Windows policy blocks the script, follow the manual steps below. Keep all security controls enabled.

   ```powershell
   .\scripts\install.ps1
   ```

2. The script selects the [latest stable GitHub release](https://api.github.com/repos/wind127/prompt-acorn/releases/latest), verifies the ZIP against `SHA256SUMS.txt` and installs into `%LOCALAPPDATA%\Programs\PromptAcorn\<version>`. It checks the window after launch. Report the executable path and whether the window opened. If another version is running, leave it open and tell the user to choose **Quit** in the tray before opening the new one.
3. Leave the library in `%APPDATA%\PromptAcorn` intact. Do not close processes, remove previous installations, enter keys or upload files. Stop on a checksum mismatch.

## Manual or offline install

Download `PromptAcorn-v1.0.2-win-x64.zip` and `SHA256SUMS.txt` from the [same release](https://github.com/wind127/prompt-acorn/releases/tag/v1.0.2). Use the actual version in the commands below.

The installer requests large ZIPs in 4 MiB ranges, retries interrupted parts and falls back to a single download if ranges are unavailable. It checks the complete ZIP before extraction. You can also download both files in your browser and use the local copy. The manifest must be next to the ZIP unless you specify `-Checksums`. Set `-InstallDir` to choose a parent folder or add `-NoLaunch` to install without starting the app.

```powershell
.\scripts\install.ps1 -Archive "$HOME\Downloads\PromptAcorn-v1.0.2-win-x64.zip" -InstallDir "$HOME\Apps\PromptAcorn"
```

Without the script, check the ZIP in PowerShell.

```powershell
Get-FileHash -LiteralPath "$HOME\Downloads\PromptAcorn-v1.0.2-win-x64.zip" -Algorithm SHA256
```

Match all 64 characters with the ZIP's line in `SHA256SUMS.txt`. Extract the full ZIP into a **new** folder. Open `PromptAcorn.exe` and confirm the library appears. If Windows blocks a file, keep its protections enabled. A checksum compares file contents and does not authenticate the publisher.

## 安装橡果签

**[下载 Windows x64 单文件 EXE · v1.0.2](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64-fast.exe)** · [EXE 校验值](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64-fast.exe.sha256) · [便携版 ZIP](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64.zip) · [ZIP 校验值](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/SHA256SUMS.txt)

[一句话安装 ZIP 版](#一句话安装-zip-版) · [手动安装 ZIP 版](#手动安装-zip-版) · [发布说明](https://github.com/wind127/prompt-acorn/releases/tag/v1.0.2)

两个版本均未签名，共用 `%APPDATA%\PromptAcorn` 中的资料库。保存提示词无需管理员权限、开发环境或 AI 密钥。

### 直接运行单文件 EXE

下载 EXE，打开对应的 [SHA-256 校验文件](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64-fast.exe.sha256)，将其中全部 64 位哈希与下面的 PowerShell 命令输出核对。若不一致请停止，保留 Windows 安全设置。

```powershell
Get-FileHash -LiteralPath "$HOME\Downloads\PromptAcorn-v1.0.2-win-x64-fast.exe" -Algorithm SHA256
```

升级或切换版本前，请先在托盘菜单中选择「退出」。直接关闭窗口只会隐藏应用。校验通过后，双击 EXE 即可打开。程序会自动解压到临时目录，需预留约 400 MB 空间。退出应用后，程序会清理这些临时文件。

### 一句话安装 ZIP 版

**将这句话交给能在本机执行命令的 AI 助手。**

```text
按 https://github.com/wind127/prompt-acorn/blob/main/INSTALL.md 安装并打开橡果签，保留已有数据。
```

1. 确认系统为 Windows x64。获取并查看本仓库的 [scripts/install.ps1](https://github.com/wind127/prompt-acorn/blob/main/scripts/install.ps1)，用当前用户在仓库根目录的 PowerShell 运行 `.\scripts\install.ps1`。若策略限制脚本，请按下方说明手动安装，保留 Windows 安全设置。
2. 脚本会下载最新正式版，核对 SHA-256，把程序解压到 `%LOCALAPPDATA%\Programs\PromptAcorn\<版本号>`，启动并检查窗口。向用户报告程序路径和窗口是否打开。
3. 保留 `%APPDATA%\PromptAcorn` 里的数据及所有旧版本。不关闭进程，不填密钥，不上传文件。若旧版仍在运行，提醒用户方便时在托盘菜单选「退出」，再打开新版。

### 手动安装 ZIP 版

下载 ZIP 和 `SHA256SUMS.txt`，在 PowerShell 中运行以下命令。

```powershell
Get-FileHash -LiteralPath "$HOME\Downloads\PromptAcorn-v1.0.2-win-x64.zip" -Algorithm SHA256
```

将输出的全部 64 位哈希与 `SHA256SUMS.txt` 中 ZIP 对应的校验值核对。若不一致，请停止安装。校验通过后，将 ZIP 完整解压到新文件夹，双击 `PromptAcorn.exe`。若 Windows 阻止运行，请保留安全设置。校验值可检查文件完整性，无法证明发布者身份。

**慢速网络与离线安装**　脚本会把大文件分成 4 MiB 的片段下载，失败的片段会重试。服务器不支持分段时自动改用单连接，完整校验通过后才会解压。也可以用浏览器下载两个文件并放在同一目录，再使用上方带 `-Archive` 的命令。`-InstallDir` 指定安装父目录，`-NoLaunch` 表示仅安装。
