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

1. **导出**：在助手点"复制导出脚本"，到 Zotero"工具 → 开发者 → 运行 JavaScript"粘贴，勾选"异步"后运行；回到助手点"加载最新清单"。
2. **下载**：点"开始下载"。一批结束后自动核验。需要登录或验证时，在论文标签页完成即可。
3. **附回**：点"复制附回脚本"，同样在 Zotero 运行。只附回核验通过的 PDF，已有 PDF 的条目会跳过。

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
test_*.cjs          JavaScript 测试（Node 18+）
test_*.py           Python 测试（需要 reportlab）
build_release.py    打发布包
```

运行测试：

```bash
for t in test_*.cjs; do node "$t" || echo "FAIL $t"; done
python -m pip install reportlab
for t in test_*.py; do PYTHONUTF8=1 PYTHONPATH=packages python "$t" || echo "FAIL $t"; done
```

打发布包（只含用户需要的文件，不含测试）：

```bash
python -I build_release.py . zotero-literature-helper-v1.3.zip
```

## 许可证

[MIT](LICENSE)。随包提供的 pypdf 使用 BSD 许可，见 `packages/pypdf-7.1.1.dist-info/licenses/LICENSE`。

本项目与 Zotero 及各出版商无关联。
