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

Please follow the terms of use of your institution and the publishers. Run Zotero's "Find Available PDF" first to get open-access copies.

## Requirements

- Chrome or Edge on Windows or macOS (not Safari or Firefox)
- Zotero (its Tools → Developer → Run JavaScript runs the export and attach scripts)
- Python 3.10 or later for local verification (the pypdf library is bundled)

## Install

1. Download `zotero-literature-helper-vX.zip` (X is the version number) from the [latest release](../../releases/latest) and unzip it into a permanent folder, e.g. `D:\文献下载助手`.
2. In Chrome (`chrome://extensions`) or Edge (`edge://extensions`) turn on Developer mode, click "Load unpacked" and choose the `extension` folder inside it.
3. Open the helper (首次设置与本机连接, the first-time setup, opens by itself while not connected), click 浏览文件夹 (browse) and pick the folder, then double-click `00_Connect_Verifier.cmd` (Mac: `00_Connect_Verifier.command`) in that folder, then return to the helper tab: it checks the connection by itself.

The connector finds Python automatically (python.org, Anaconda / Miniconda, Microsoft Store, the py launcher, Homebrew, pyenv and more). If it cannot, it asks you to drag `python.exe` (Mac: `python3`) into the window and remembers it; you can also set the environment variable `LITERATURE_HELPER_PYTHON`.

## Everyday use

![The helper page (Chinese interface): export the list, download and verify, attach to Zotero](docs/images/helper_page.png)

Before you start, select the items in Zotero and use right-click → Find Available PDFs. That gets the open-access full texts; the helper handles the rest.

### Step 1: export the list

1. In Zotero, select the items you need full texts for. You can select a whole collection (`Ctrl+A`). Items that already have a PDF are skipped.
2. In the helper page, click 复制导出脚本 (copy export script).
3. In Zotero, open Tools → Developer → Run JavaScript, paste the script, tick "Run as async function" and click Run. The script writes a `论文清单_<date>_<time>.json` list into the helper folder.
4. Back in the helper, click 加载最新清单 (load latest list). When it shows 已载入 N 篇 (N papers loaded), you are ready.

### Step 2: download and verify

1. Click 开始下载 (start download). The helper opens each paper page in turn, with publishers interleaved, downloads the PDF and closes the tab. Keep the helper page open while it runs.
2. Papers are 30 seconds apart by default, with a countdown on the page. You can change the interval under 下载设置 (download settings). More than 15 papers from one platform triggers a warning, but everything is still downloaded.
3. If a page needs a login or a human check, the helper waits for you. Finish it in that paper's tab, then click 验证完成，重试 (done, retry). It waits 180 seconds by default, then skips the paper.
4. If a site says you are making too many requests or blocks access, the round stops at once. Wait a few hours, check that paper pages open normally, then click start again. Papers already downloaded are not downloaded again.
5. When all papers are processed, the helper verifies them automatically: each PDF must be complete and readable. Expand 论文处理结果 (results) to see the status of each paper.

For papers the helper could not get:
- Download the PDF yourself, click 补录 PDF (assign PDF) on that paper in the results table, pick the file, then click 核验已下载文件 (verify downloaded files).
- To see everything that is missing, click 导出未下载清单 (export missing list) to get a CSV file.

### Step 3: attach to Zotero

1. In the helper page, click 复制附回脚本 (copy attach script).
2. Run it in Zotero the same way (Tools → Developer → Run JavaScript, "Run as async function").
3. Verified PDFs are attached to their items, and a PDF icon appears next to each item. The result is shown in the window and saved as `import_result.txt` in the helper folder. Items that already have a PDF are skipped.

### Where the records are

- Downloaded PDFs, the download record `browser_downloads.json` and the missing list: the 论文下载 folder in your browser's download folder.
- The verification report `download_report.json` and the attach result `import_result.txt`: the helper folder.
- These fixed-name files are replaced each time, and the previous ones are kept with a timestamp: download records in 论文下载/下载记录/, reports in 核验记录/, attach results in 附回记录/. Switching to a new list does not lose the old records.

## Supported platforms

PDF detection: ScienceDirect (Elsevier), ACS, Wiley, Springer, Nature, RSC, MDPI.

Access-state detection also covers Taylor & Francis, Cambridge and others. For other sites, assign PDFs manually.

## Testing status (v1.3)

- Windows: tested with real papers (extension, local connection, download and verification).
- macOS: the scripts target the bash 3.2 that ships with macOS and were checked by simulation, but **have not been run on a real Mac yet**. Mac users should try 1–2 papers first; reports are welcome.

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
python -I tools/build_release.py . zotero-literature-helper-v1.3.zip
```

## License

[MIT](LICENSE). The bundled pypdf is under the BSD licence; see `packages/pypdf-7.1.1.dist-info/licenses/LICENSE`.

This project is not affiliated with Zotero or any publisher.
