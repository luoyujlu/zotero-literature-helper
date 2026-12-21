# 文献下载助手（Zotero Literature Helper）

[English](README.en.md)

一个 Chrome / Edge 浏览器扩展，配合 Zotero 使用：把 Zotero 里选中的论文按清单逐篇打开出版社网页，**用你自己已有的访问权限**下载全文 PDF，检查下载的文件是否完整可用，再附回到 Zotero 对应条目。

适合需要一次获取几十篇订阅论文全文的场景，比如写综述、做系统评价。

![三步流程：在 Zotero 选中条目 → 浏览器扩展逐篇下载 → 本机核验后附回 Zotero](docs/images/flow_zh.png)

## 它做什么，不做什么

做：

- 从 Zotero 导出选中条目（DOI、题名、网址），在浏览器里逐篇打开论文页，识别 PDF 链接并下载。
- 识别"无权限""需要机构登录""需要人机验证""网站封锁或请求过于频繁"等页面状态。无权限的自动跳过，需要你操作的会等你处理。
- 自动下载不成功时，可以把你手动下载的 PDF"补录"到对应条目。
- 用本机 Python 程序核验 PDF（存在、下载完整、能解析），只把核验通过的文件附回 Zotero。

不做：

- **不绕过登录、付费墙或验证码，不购买文章。** 你没有权限的论文，它也拿不到。
- 不做随机间隔、伪装浏览器、换 IP 等规避网站访问限制的功能。
- 不核对 PDF 内容是否就是这篇论文（按条目和文件的对应关系附回）。

## 控制访问频率

出版社网站会限制短时间内的大量访问。助手默认这样控制：

- 每篇默认间隔 30 秒（建议值，可在"下载设置"里修改，低于 30 秒时会提醒）。
- 同一平台建议一次不超过 15 篇；超过时会提醒，但照常下载整份清单。不同出版社的论文穿插进行。
- 网站提示封锁或请求过于频繁时，本批立即停止，不再请求后面的论文。

## 使用须知

- 只下载你有权访问的论文，用于个人研究和阅读。
- 使用前先查看本机构和各出版商的使用条款。有的条款禁止任何自动下载，违反条款可能导致出版商封锁整个机构的访问。
- 不要用它大批量建库。需要大规模获取全文时，使用出版商的官方渠道，例如 Elsevier 的 [Text and Data Mining API](https://dev.elsevier.com/)。
- 先在 Zotero 里对条目使用"查找全文"，开放获取的全文这样就能拿到，助手只处理剩下的。
- 本软件按 [MIT 许可](LICENSE)"按原样"提供，使用后果由使用者自行承担。

## 需要什么

- Windows 或 macOS 上的 Chrome 或 Edge（不支持 Safari、Firefox）
- Zotero（用它的"工具 → 开发者 → 运行 JavaScript"导出清单和附回）
- Python 3.10 或更高版本（本机核验用；PDF 解析库 pypdf 已随包提供，不用另装）

## 安装

1. 到 [Releases 最新版本](../../releases/latest) 下载 `zotero-literature-helper-vX.zip`（X 为版本号），解压到一个固定的文件夹，例如 `D:\文献下载助手`。Mac 上请放在个人文件夹下（例如 `/Users/你的用户名/literature-helper`），不要放在“下载”“文稿”或“桌面”里，否则浏览器启动的核验程序会立即退出（检查连接显示“Native host has exited”）。
2. 在 Chrome（`chrome://extensions`）或 Edge（`edge://extensions`）打开 **开发者模式**，点 **加载解压缩的扩展**，选这个文件夹里的 `extension`。

详细说明见解压后的 `使用说明.txt` 和 `Mac使用说明.txt`。

## 首次连接（只做一次）

核验和附回要用到本机的 Python 程序，第一次使用前先把助手和它连上。

![助手页面的“首次设置与本机连接”：浏览文件夹、检查连接、复制扩展编号](docs/images/setup_page.png)

1. 点浏览器工具栏里的 **文献下载助手** 图标，打开助手页面。还没连接时，页面顶部的 **首次设置与本机连接** 会自动展开。
2. 点 **浏览文件夹**，选中解压后的助手文件夹。浏览器询问权限时，点允许。
3. 在这个文件夹里双击 `00_Connect_Verifier.cmd`（Mac 双击 `00_Connect_Verifier.command`）。窗口显示"已连接 Chrome 和 Edge"后，关掉窗口。
4. 回到助手页面。助手会自动检查连接，连上后顶部一栏显示"本机已连接"。

连接窗口要求输入扩展编号时，在助手页面点 **复制扩展编号**，粘贴到窗口里，按回车。

Mac 上第一次双击 `00_Connect_Verifier.command` 时，macOS 可能拦下它，提示无法打开。因为脚本是从网上下载的，没有经过 Apple 公证。放行步骤：

1. 关掉提示窗口。
2. 打开 **系统设置 → 隐私与安全性**，往下拉到 **安全性**，找到被阻止的 `00_Connect_Verifier.command`。
3. 点旁边的 **仍要打开**，按提示输入 Mac 登录密码。
4. 再双击一次脚本，在弹出的窗口里点 **打开**。

每个脚本只需要放行一次。`02_Verify_Downloads.command` 被拦时也这样处理。

连接程序会自动查找 Python 3.10 或更高版本，包括 python.org 安装版、Anaconda、Miniconda、Microsoft Store 版、py 启动器、Homebrew 和 pyenv。找不到时，窗口会让你把 `python.exe`（Mac 为 `python3`）拖进去，再按回车，助手会记住这个位置。也可以用环境变量 `LITERATURE_HELPER_PYTHON` 指定。

移动助手文件夹或换电脑后，重新做一遍这几步。

## 日常使用

![助手页面：导出清单、下载并核验、附回 Zotero](docs/images/helper_page.png)

开始前，先在 Zotero 里选中条目，右键点 **查找全文**（Zotero 6 叫"查找可用 PDF"）。开放获取的全文这样就能拿到，剩下的交给助手。

### 第 1 步：导出清单

1. 在 Zotero 里选中要下载全文的条目。已有 PDF 的条目会被跳过。
2. 在助手页面点 **复制导出脚本**。
3. 在 Zotero 打开 **工具 → 开发者 → 运行 JavaScript**，粘贴脚本。
4. 勾选 **Run as async function**，点 **Run**。
5. 回到助手页面，点 **加载最新清单**。页面显示"已载入 N 篇"。

### 第 2 步：下载并核验

1. 点 **开始下载**。助手逐篇打开论文页，下载 PDF，再关掉这个标签页。下载期间不要关闭助手页面。
2. 每两篇之间默认间隔 30 秒。要改间隔，打开 **下载设置**。
3. 遇到登录或人机验证时，助手会暂停。在论文的标签页里完成验证，再点 **验证完成，重试**。180 秒内没完成的论文会被跳过。
4. 网站提示访问过于频繁或拒绝访问时，本批立即停止。隔几个小时再点 **开始下载**。已下载的论文不会重复下载。
5. 全部处理完后，助手自动核验每个 PDF 是否完整、能打开。每篇的结果在 **论文处理结果** 里。

助手没下到的论文，可以这样处理：

- 自己下载 PDF，在结果表里点这篇的 **补录 PDF** 并选中文件，再点 **核验已下载文件**。
- 点 **导出未下载清单**，得到一份列出这些论文的 CSV 表格。

每篇下载都弹出保存窗口时，在浏览器下载设置（Chrome：`chrome://settings/downloads`）里关掉“下载前询问每个文件的保存位置”。

论文的 PDF 只在浏览器里打开、一直不下载时，把浏览器设成直接下载 PDF。在 **下载设置** 里点 **PDF 下载设置** 可以直接打开这个设置页：Chrome 选"下载 PDF 文件"，Edge 打开"始终下载 PDF 文件"。

### 第 3 步：附回 Zotero

1. 在助手页面点 **复制附回脚本**。
2. 在 Zotero 按第 1 步的方法运行脚本。
3. 核验通过的 PDF 会挂到对应条目下。已有 PDF 的条目会被跳过。

### 记录文件在哪

| 文件 | 位置 | 旧版本另存到 |
| --- | --- | --- |
| PDF、下载记录 `browser_downloads.json`、未下载清单 | 浏览器下载目录里的 `论文下载/` | `论文下载/下载记录/` |
| 核验报告 `download_report.json` | 助手文件夹 | `核验记录/` |
| 附回结果 `import_result.txt` | 助手文件夹 | `附回记录/` |

每次运行都会覆盖固定名称的文件，旧文件按时间另存，换了清单也找得回来。

## 已支持的出版平台

自动识别 PDF：ScienceDirect（Elsevier）、ACS、Wiley、Springer、Nature、RSC、MDPI，以及 v1.5 新增的 The Lancet、JMIR（后两个按真实页面结构编写，尚待更多实测）。

访问状态识别另外覆盖 Taylor & Francis、Cambridge 等。其他网站可以用"补录"手动对应 PDF。

## 验证情况（v1.6）

- Windows：已实测扩展加载、本机连接、真实论文下载和核验。
- macOS：已在一台 Mac 上用 Chrome 实测本机连接、真实论文下载（3 篇）和核验（通过 3 篇）；附回 Zotero 尚未在 Mac 上实测。助手文件夹要放在个人文件夹下，不要放在“下载”“文稿”或“桌面”里。

## 开发

```text
extension/          浏览器扩展（Manifest V3）
packages/pypdf/     随包提供的 pypdf 7.1.1（BSD 许可）
*.cmd / *.command   Windows / Mac 的连接和核验入口
find_python.*       查找 Python 3.10+
native_verify.py    本机核验程序（native messaging host）
verify_downloads.py PDF 核验
install_native.py   登记本机核验程序
01_*.js / 03_*.js   Zotero 导出和附回脚本
docs/images/        README 用图
tests/              JavaScript 测试（Node 18+）和 Python 测试（部分需要 reportlab）
tools/              打发布包的脚本
```

运行测试：

```bash
for t in tests/test_*.cjs; do node "$t" || echo "FAIL $t"; done
python -m pip install reportlab
for t in tests/test_*.py; do PYTHONUTF8=1 python "$t" || echo "FAIL $t"; done
```

打发布包（只含用户需要的文件，不含测试）：

```bash
python -I tools/build_release.py . zotero-literature-helper-v1.6.zip
```

## 许可证

[MIT](LICENSE)。随包提供的 pypdf 使用 BSD 许可，见 `packages/pypdf-7.1.1.dist-info/licenses/LICENSE`。

本项目与 Zotero 及各出版商无关联。
