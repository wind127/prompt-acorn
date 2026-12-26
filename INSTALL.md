# Install PromptAcorn

**[Windows x64 ZIP · v1.0.2](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64.zip)** · [SHA-256 checksums](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/SHA256SUMS.txt) · [Manual installation](#manual-or-offline-install) · [简体中文](#安装橡果签) · [Release notes](https://github.com/wind127/prompt-acorn/releases/tag/v1.0.2)

For Windows x64. Verify the ZIP, extract it to a new folder and open `PromptAcorn.exe`. Quit any previous copy from the tray first. No administrator access, developer tools or AI key required to save a prompt.

## Run the single EXE

The [single EXE from v1.0.0](https://github.com/wind127/prompt-acorn/releases/download/v1.0.0/PromptAcorn-v1.0.0-win-x64-fast.exe) predates the new settings screen. The [startup comparison](docs/verification.md#single-file-windows-exe) measured a 5.00 s median to the first window, down from 8.42 s for the original single EXE. Both single EXEs tested contain the v1.0.0 app files. Your timings will depend on the machine.

Download the 122.5 MiB file ending in `-fast.exe` and double-click it. Allow a few seconds for startup and about 400 MB of free space in your temporary folder. No installation or administrator access is required. The EXE and ZIP share your library in `%APPDATA%\PromptAcorn`. Closing the window hides the app. Choose **Quit** in the tray to release the temporary files before switching builds.

Both builds are unsigned. To verify the EXE, open [PromptAcorn-v1.0.0-win-x64-fast.exe.sha256](https://github.com/wind127/prompt-acorn/releases/download/v1.0.0/PromptAcorn-v1.0.0-win-x64-fast.exe.sha256) and compare its 64-digit hash with the PowerShell output below. Stop if they differ. Keep Windows protections enabled.

```powershell
Get-FileHash -LiteralPath "$HOME\Downloads\PromptAcorn-v1.0.0-win-x64-fast.exe" -Algorithm SHA256
```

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

适用于 Windows x64。保存提示词无需管理员权限、开发环境或 AI 密钥。

**[下载 Windows x64 便携 ZIP · v1.0.2](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/PromptAcorn-v1.0.2-win-x64.zip)** · [SHA-256 校验文件](https://github.com/wind127/prompt-acorn/releases/download/v1.0.2/SHA256SUMS.txt) · [发布说明](https://github.com/wind127/prompt-acorn/releases/tag/v1.0.2)

下载 ZIP 和校验文件后，在 PowerShell 中运行以下命令。核对输出的全部 64 位哈希与 `SHA256SUMS.txt` 中的对应值。一致后，将 ZIP 完整解压到新文件夹，双击 `PromptAcorn.exe`。升级前请先从托盘退出旧版。

```powershell
Get-FileHash -LiteralPath "$HOME\Downloads\PromptAcorn-v1.0.2-win-x64.zip" -Algorithm SHA256
```

### 直接运行单文件 EXE

[单文件 EXE](https://github.com/wind127/prompt-acorn/releases/download/v1.0.0/PromptAcorn-v1.0.0-win-x64-fast.exe) 仍为 v1.0.0，未包含新版设置页。该版本的两种单文件封装包含相同的应用文件。在同一台电脑上[对照测试三轮](docs/verification.md#single-file-windows-exe)，首次打开窗口的中位时间从 8.42 秒降至 5.00 秒。实际速度取决于设备。

下载文件名以 `-fast.exe` 结尾的 122.5 MiB 单文件版，双击后稍等几秒即可打开。程序会自动解压到临时目录，需预留约 400 MB 空间，无需手动解压、安装或管理员权限。EXE 和 ZIP 版共用 `%APPDATA%\PromptAcorn` 中的资料库。关闭窗口会隐藏到托盘。切换版本前，请在托盘菜单中选择「退出」，让程序清理临时文件。

两个版本均未签名。校验 EXE 时，打开 [PromptAcorn-v1.0.0-win-x64-fast.exe.sha256](https://github.com/wind127/prompt-acorn/releases/download/v1.0.0/PromptAcorn-v1.0.0-win-x64-fast.exe.sha256)，将其中全部 64 位哈希与下面的 PowerShell 命令输出核对。若不一致请停止，保留 Windows 安全设置。

```powershell
Get-FileHash -LiteralPath "$HOME\Downloads\PromptAcorn-v1.0.0-win-x64-fast.exe" -Algorithm SHA256
```

### 一句话安装 ZIP 版

**将这句话交给能在本机执行命令的 AI 助手。**

```text
按 https://github.com/wind127/prompt-acorn/blob/main/INSTALL.md 安装并打开橡果签，保留已有数据。
```

1. 确认系统为 Windows x64。获取并查看本仓库的 [scripts/install.ps1](https://github.com/wind127/prompt-acorn/blob/main/scripts/install.ps1)，用当前用户在仓库根目录的 PowerShell 运行 `.\scripts\install.ps1`。若策略限制脚本，请按下方说明手动安装，保留 Windows 安全设置。
2. 脚本会下载最新正式版，核对 SHA-256，把程序解压到 `%LOCALAPPDATA%\Programs\PromptAcorn\<版本号>`，启动并检查窗口。向用户报告程序路径和窗口是否打开。
3. 保留 `%APPDATA%\PromptAcorn` 里的数据及所有旧版本。不关闭进程，不填密钥，不上传文件。若旧版仍在运行，提醒用户方便时在托盘菜单选「退出」，再打开新版。

**手动安装 ZIP 版**　下载和校验步骤见[安装橡果签](#安装橡果签)。校验值不一致时请停止安装。若 Windows 阻止运行，请保留安全设置。校验值可检查文件完整性，无法证明发布者身份。

**慢速网络与离线安装**　脚本会把大文件分成 4 MiB 的片段下载，失败的片段会重试。服务器不支持分段时自动改用单连接，完整校验通过后才会解压。也可以用浏览器下载两个文件并放在同一目录，再使用上方带 `-Archive` 的命令。`-InstallDir` 指定安装父目录，`-NoLaunch` 表示仅安装。
