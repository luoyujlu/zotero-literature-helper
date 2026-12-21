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

请遵守你所在机构和出版商的使用条款。建议先在 Zotero 里对条目使用"查找可用 PDF"，开放获取的全文这样就能拿到。

## 需要什么

- Windows 或 macOS 上的 Chrome 或 Edge（不支持 Safari、Firefox）
- Zotero（用它的"工具 → 开发者 → 运行 JavaScript"导出清单和附回）
- Python 3.10 或更高版本（本机核验用；PDF 解析库 pypdf 已随包提供，不用另装）

## 安装

1. 到 [Releases 最新版本](../../releases/latest) 下载 `zotero-literature-helper-vX.zip`（X 为版本号），解压到一个固定的文件夹，例如 `D:\文献下载助手`。
2. 在 Chrome（`chrome://extensions`）或 Edge（`edge://extensions`）打开"开发者模式"，点"加载解压缩的扩展"，选这个文件夹里的 `extension`。
3. 打开助手（还没连接时会自动展开"首次设置与本机连接"），点"浏览文件夹"选中这个文件夹，再双击文件夹里的 `00_Connect_Verifier.cmd`（Mac：`00_Connect_Verifier.command`），再回到助手页面，它会自动检查连接。

连接程序会自动查找 Python（python.org 安装版、Anaconda / Miniconda、Microsoft Store 版、py 启动器、Homebrew、pyenv 等）。找不到时会提示你把 `python.exe`（Mac 为 `python3`）拖进窗口，并记住这个位置；也可以用环境变量 `LITERATURE_HELPER_PYTHON` 指定。

详细说明见解压后的 `使用说明.txt` 和 `Mac使用说明.txt`。

## 日常使用

![助手页面：导出清单、下载并核验、附回 Zotero](docs/images/helper_page.png)

开始前建议先在 Zotero 里选中这些条目，右键"查找可用 PDF"。开放获取的全文这样就能拿到，剩下的再交给助手。

### 第 1 步：导出清单

1. 在 Zotero 里选中要下载全文的条目，可以选一个分类里的全部条目（`Ctrl+A`）。已有 PDF 的条目会自动略过。
2. 在助手页面点"复制导出脚本"。
3. 在 Zotero 打开"工具 → 开发者 → 运行 JavaScript"，粘贴脚本，勾选"Run as async function"（异步运行），点"Run"。脚本会在助手文件夹里生成一份`论文清单_日期_时间.json`。
4. 回到助手页面，点"加载最新清单"。看到"已载入 N 篇"就可以下载了。

### 第 2 步：下载并核验

1. 点"开始下载"。助手会按出版社穿插的顺序，逐篇打开论文页、下载 PDF，处理完一篇就关掉它的标签页。下载过程中请保持助手页面打开。
2. 每两篇之间默认间隔 30 秒，页面上会显示倒计时。间隔可以在"下载设置"里改。同一平台超过 15 篇时会提醒，但照常下载。
3. 遇到需要登录或人机验证的页面，助手会停下来等你。在那个论文标签页里完成登录或验证，再回到助手点"验证完成，重试"。默认等 180 秒，超时就跳过这一篇。
4. 网站提示访问太频繁或被封锁时，本批立即停止。请隔几个小时，确认能正常打开论文页后再点"开始下载"，已下载的不会重复下载。
5. 全部处理完后，助手会自动核验：检查每个 PDF 是否下载完整、能正常打开。展开"论文处理结果"可以看到每篇的状态。

自动下载不成功的论文：
- 自己在浏览器里下载 PDF，然后在结果表里点那一篇的"补录 PDF"，选中文件，再点"核验已下载文件"。
- 想一次看清哪些没下到，点"导出未下载清单"，会得到一份 CSV 表格。

### 第 3 步：附回 Zotero

1. 在助手页面点"复制附回脚本"。
2. 在 Zotero 用同样的方法运行（工具 → 开发者 → 运行 JavaScript，勾选"Run as async function"）。
3. 运行结束后，核验通过的 PDF 会挂到对应条目下，Zotero 里每条右侧出现 PDF 图标。运行结果会显示在窗口里，也保存在助手文件夹的 `import_result.txt`。已有 PDF 的条目会跳过，不会重复添加。

### 记录文件在哪

- 下载的 PDF、下载记录 `browser_downloads.json`、未下载清单：浏览器下载目录里的"论文下载"文件夹。
- 核验报告 `download_report.json`、附回结果 `import_result.txt`：助手文件夹。
- 这些固定名字的文件每次都会更新，旧的会另存带时间的备份：下载记录在"论文下载/下载记录/"，核验报告在"核验记录/"，附回结果在"附回记录/"。换了清单也能找回以前的记录。

## 已支持的出版平台

自动识别 PDF：ScienceDirect（Elsevier）、ACS、Wiley、Springer、Nature、RSC、MDPI。

访问状态识别另外覆盖 Taylor & Francis、Cambridge 等。其他网站可以用"补录"手动对应 PDF。

## 验证情况（v1.3）

- Windows：已实测扩展加载、本机连接、真实论文下载和核验。
- macOS：脚本按 macOS 自带 bash 编写并做过模拟检查，**尚未在 Mac 实机上运行验证**。Mac 用户首次使用建议先选 1–2 篇试一遍下载、核验和附回，欢迎反馈。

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
python -I tools/build_release.py . zotero-literature-helper-v1.3.zip
```

## 许可证

[MIT](LICENSE)。随包提供的 pypdf 使用 BSD 许可，见 `packages/pypdf-7.1.1.dist-info/licenses/LICENSE`。

本项目与 Zotero 及各出版商无关联。
