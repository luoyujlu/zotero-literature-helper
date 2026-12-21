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

1. **Export**: click 复制导出脚本 (copy export script), paste it into Zotero → Tools → Developer → Run JavaScript, tick "Run as async function" and run; then click 加载最新清单 (load latest list).
2. **Download**: click 开始下载 (start). Each round is verified when it ends. Complete any login or verification in the paper's tab.
3. **Attach**: click 复制附回脚本 (copy attach script) and run it in Zotero the same way. Only verified PDFs are attached; items that already have a PDF are skipped.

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
test_*.cjs          JavaScript tests (Node 18+)
test_*.py           Python tests (need reportlab)
build_release.py    builds the release zip
```

Run the tests:

```bash
for t in test_*.cjs; do node "$t" || echo "FAIL $t"; done
python -m pip install reportlab
for t in test_*.py; do PYTHONUTF8=1 PYTHONPATH=packages python "$t" || echo "FAIL $t"; done
```

Build the release zip (user files only, no tests):

```bash
python -I build_release.py . zotero-literature-helper-v1.3.zip
```

## License

[MIT](LICENSE). The bundled pypdf is under the BSD licence; see `packages/pypdf-7.1.1.dist-info/licenses/LICENSE`.

This project is not affiliated with Zotero or any publisher.
