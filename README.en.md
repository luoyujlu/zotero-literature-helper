# Zotero Literature Helper (文献下载助手)

[中文](README.md)

A Chrome / Edge extension that works with Zotero. It opens the publisher page of each paper you selected in Zotero, downloads the full-text PDF **using the access you already have**, checks that each downloaded file is a complete, readable PDF, and attaches it back to the matching Zotero item.

It is meant for fetching dozens of subscription papers at once, for example when writing a review or a systematic review.

The interface and the bundled user guides are in Chinese.

![Three steps: select items in Zotero → the extension downloads the PDFs → verify and attach them back to Zotero](docs/images/flow_en.png)

## What it does and does not do

It does:

- Export the selected Zotero items (DOI, title, URL), open each paper page in the browser, find the PDF link and download it.
- Recognise page states such as "no access", "institutional login required", "human verification" and "blocked / too many requests". Papers without access are skipped; pages that need you are held until you act.
- Let you "assign" (补录) a PDF you downloaded yourself to its item when automatic download fails.
- Check PDFs with a local Python program (file exists, download complete, parses) and attach only files that pass.

It does not:

- **Bypass logins, paywalls or CAPTCHAs, or buy articles.** If you have no access to a paper, neither does the helper.
- Randomise timing, disguise the browser, rotate IPs or otherwise evade a site's access limits.
- Check that a PDF's content is the right paper (files are attached by the item-to-file mapping).

## Request pacing

Publisher sites limit bursts of requests. By default the helper:

- Waits 30 s between papers (recommended value; can be changed under 下载设置 "download settings", with a warning below 30 s).
- Recommends at most 15 papers per platform at a time; above that it warns but still downloads the whole list. Publishers are interleaved.
- Stops the round at once when a site reports a block or too many requests, and requests nothing further.

## Before you use it

- Download only papers that you are entitled to access, for your own research and reading.
- Check the terms of use of your institution and of each publisher first. Some terms forbid any automated download, and a breach can get the whole institution blocked by the publisher.
- Do not use the helper to build a large corpus. For large-scale access, use the publisher's official channel, such as the Elsevier [Text and Data Mining API](https://dev.elsevier.com/).
- Run Zotero's **Find Full Text** first. Zotero gets the open-access copies, and the helper handles the rest.
- The software is provided "as is" under the [MIT License](LICENSE). You are responsible for how you use it.

## Requirements

- Chrome or Edge on Windows or macOS (not Safari or Firefox)
- Zotero (its Tools → Developer → Run JavaScript runs the export and attach scripts)
- Python 3.10 or later for local verification (the pypdf library is bundled)

## Install

1. Download `zotero-literature-helper-vX.zip` (X is the version number) from the [latest release](../../releases/latest). Unzip it into a permanent folder, for example `D:\文献下载助手`. On a Mac, put it directly in your home folder (for example `/Users/yourname/literature-helper`). Do not use Downloads, Documents, or Desktop: If you do, the verifier exits as soon as the browser starts it, and the connection check shows "Native host has exited".
2. In Chrome (`chrome://extensions`) or Edge (`edge://extensions`), turn on **Developer mode**. Click **Load unpacked** and select the `extension` folder inside it.

## Connect once

Verifying and attaching use a local Python program. Connect the helper to it before the first use.

![The first-time setup panel (Chinese interface): browse folder, check connection, copy extension ID](docs/images/setup_page.png)

1. Click the **文献下载助手** icon in the browser toolbar to open the helper page. Until it is connected, **首次设置与本机连接** (first-time setup) at the top of the page opens by itself.
2. Click **浏览文件夹** (browse folder) and select the unzipped helper folder. If the browser asks for permission, allow it.
3. In that folder, double-click `00_Connect_Verifier.cmd` (Mac: `00_Connect_Verifier.command`). When the window shows 已连接 Chrome 和 Edge (connected), close it.
4. Go back to the helper page. The helper checks the connection by itself and shows 本机已连接 (connected) at the top.

If the connection window asks for the extension ID, click **复制扩展编号** (copy extension ID) in the helper page. Paste it into the window and press Enter.

On a Mac, the first double-click on `00_Connect_Verifier.command` may be blocked with a message that the script cannot be opened. This happens because the script comes from the internet and is not notarized by Apple. To allow it:

1. Close the message.
2. Open **System Settings → Privacy & Security** and scroll down to **Security**. Find the entry for the blocked `00_Connect_Verifier.command`.
3. Click **Open Anyway** next to it. Enter your Mac login password if asked.
4. Double-click the script again. In the window that opens, click **Open**.

You do this once per script. If `02_Verify_Downloads.command` is blocked, allow it the same way.

The connector looks for Python 3.10 or later, including the python.org installer, Anaconda, Miniconda, the Microsoft Store version, the py launcher, Homebrew, and pyenv. If it finds none, it asks you to drag `python.exe` (Mac: `python3`) into the window and press Enter. The helper remembers that location. You can also set the environment variable `LITERATURE_HELPER_PYTHON`.

If you move the helper folder or switch computers, repeat these steps.

## Everyday use

![The helper page (Chinese interface): export the list, download and verify, attach to Zotero](docs/images/helper_page.png)

Before you start, select the items in Zotero, right-click, and choose **Find Full Text** (**Find Available PDF** in Zotero 6). Zotero gets the open-access full texts, and the helper handles the rest.

### Step 1: export the list

1. In Zotero, select the items that need full texts. The export skips items that already have a PDF.
2. In the helper page, click **复制导出脚本** (copy export script).
3. In Zotero, open **Tools → Developer → Run JavaScript** and paste the script.
4. Select **Run as async function** and click **Run**.
5. In the helper page, click **加载最新清单** (load latest list). The page shows 已载入 N 篇 (N papers loaded).

### Step 2: download and verify

1. Click **开始下载** (start download). The helper opens each paper page, downloads the PDF, and closes the tab. Keep the helper page open while it runs.
2. Downloads start 30 seconds apart by default. To change the interval, open **下载设置** (download settings).
3. If a page asks for a login or a human check, the helper pauses. Complete the check in the paper's tab, then click **验证完成，重试** (done, retry). The helper skips a paper after 180 seconds.
4. If a site reports too many requests or blocks access, the round stops at once. Wait a few hours, then click **开始下载** again. The helper does not download a paper twice.
5. After the last paper, the helper checks that each PDF is complete and opens. See **论文处理结果** (results) for each paper.

For papers that the helper could not download, you have two options:

- Download the PDF yourself. In the results table, click **补录 PDF** (assign PDF) for that paper and select the file. Then click **核验已下载文件** (verify downloaded files).
- Click **导出未下载清单** (export missing list) to get a CSV file of these papers.

If a save window opens for every download, turn off "Ask where to save each file before downloading" in the browser's download settings (Chrome: `chrome://settings/downloads`).

If a paper's PDF only opens in the browser and is never downloaded, set the browser to download PDFs. Under **下载设置** (download settings), click **PDF 下载设置** (PDF download settings) to open that setting. In Chrome, choose "Download PDFs". In Edge, turn on "Always download PDF files".

### Step 3: attach to Zotero

1. In the helper page, click **复制附回脚本** (copy attach script).
2. In Zotero, run the script the same way as in step 1.
3. Zotero attaches each verified PDF to its item. Items that already have a PDF are skipped.

### Where the records are

| File | Location | Older copies |
| --- | --- | --- |
| PDFs, the download record `browser_downloads.json`, and the missing list | `论文下载/` in your browser's download folder | `论文下载/下载记录/` |
| Verification report `download_report.json` | The helper folder | `核验记录/` |
| Attach result `import_result.txt` | The helper folder | `附回记录/` |

Each run replaces the fixed-name files and keeps the old ones with a timestamp, so records from an earlier list stay available.

## Supported platforms

PDF detection: ScienceDirect (Elsevier), ACS, Wiley, Springer, Nature, RSC, MDPI, and, new in v1.5, The Lancet and JMIR. The rules for these two follow their live article pages but need more real-world testing.

Access-state detection also covers Taylor & Francis, Cambridge and others. For other sites, assign PDFs manually.

## Testing status (v1.6)

- Windows: tested with real papers (extension, local connection, download and verification).
- macOS: tested on one Mac with Chrome: connection, real paper downloads (3 papers), and verification (3 passed). Attaching to Zotero has not been tested on a Mac yet. Keep the helper folder in your home folder, not in Downloads, Documents, or Desktop.

## Development

```text
extension/          the browser extension (Manifest V3)
packages/pypdf/     bundled pypdf 7.1.1 (BSD licence)
*.cmd / *.command   Windows / Mac entry points for connecting and verifying
find_python.*       locate Python 3.10+
native_verify.py    local verification program (native messaging host)
verify_downloads.py PDF checks
install_native.py   registers the native messaging host
01_*.js / 03_*.js   Zotero export and attach scripts
docs/images/        images used in the README
tests/              JavaScript tests (Node 18+) and Python tests (some need reportlab)
tools/              builds the release zip
```

Run the tests:

```bash
for t in tests/test_*.cjs; do node "$t" || echo "FAIL $t"; done
python -m pip install reportlab
for t in tests/test_*.py; do PYTHONUTF8=1 python "$t" || echo "FAIL $t"; done
```

Build the release zip (user files only, no tests):

```bash
python -I tools/build_release.py . zotero-literature-helper-v1.6.zip
```

## License

[MIT](LICENSE). The bundled pypdf is under the BSD licence; see `packages/pypdf-7.1.1.dist-info/licenses/LICENSE`.

This project is not affiliated with Zotero or any publisher.
