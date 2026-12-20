# Sourced by the .command files: sets PY to a real Python 3.10 or newer, or leaves it empty.
#   source ./find_python.sh          search only
#   source ./find_python.sh --ask    search; if nothing is found, ask the user to drag python3 in, and remember it
# Search order: LITERATURE_HELPER_PYTHON, remembered python_path.txt, python3 on PATH, Homebrew,
# python.org installers, Anaconda / Miniconda / Miniforge, pyenv. Every candidate must run and report 3.10+.
# Written for the bash 3.2 that ships with macOS.

_lh_here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PY=""

_lh_try() {
  [ -n "$PY" ] && return 0
  local p="$1"
  [ -z "$p" ] && return 0
  if [ -d "$p" ]; then
    local n
    for n in bin/python3 python3 bin/python python; do
      if [ -f "$p/$n" ]; then _lh_try "$p/$n"; return 0; fi
    done
    return 0
  fi
  [ -x "$p" ] || return 0
  # Without the Command Line Tools, /usr/bin/python3 only opens an install dialog.
  if [ "$p" = /usr/bin/python3 ] && ! xcode-select -p >/dev/null 2>&1; then return 0; fi
  "$p" -c 'import sys;sys.exit(0 if sys.version_info>=(3,10) else 1)' >/dev/null 2>&1 && PY="$p"
  return 0
}

_lh_try "$LITERATURE_HELPER_PYTHON"
if [ -z "$PY" ] && [ -f "$_lh_here/python_path.txt" ]; then
  _lh_try "$(head -n 1 "$_lh_here/python_path.txt")"
fi
if [ -z "$PY" ]; then
  for _lh_c in \
    "$(command -v python3 2>/dev/null)" \
    /opt/homebrew/bin/python3 /usr/local/bin/python3 \
    /Library/Frameworks/Python.framework/Versions/3.1[0-9]/bin/python3 \
    "$HOME"/anaconda3/bin/python3 "$HOME"/miniconda3/bin/python3 "$HOME"/miniforge3/bin/python3 "$HOME"/mambaforge/bin/python3 \
    /opt/anaconda3/bin/python3 /opt/miniconda3/bin/python3 /opt/homebrew/anaconda3/bin/python3 \
    /opt/homebrew/Caskroom/miniconda/base/bin/python3 /usr/local/Caskroom/miniconda/base/bin/python3 \
    "$HOME"/.pyenv/shims/python3 \
    /usr/bin/python3
  do _lh_try "$_lh_c"; done
fi

if [ -z "$PY" ] && [ "$1" = "--ask" ]; then
  echo '没有自动找到 Python 3.10 或更高版本。'
  echo
  echo '如果电脑上已经装了 Python：找到它的 python3（例如 Anaconda 文件夹里的 bin/python3），拖进这个窗口，然后按回车。助手会记住这个位置，以后不用再选。'
  echo '如果还没装：直接按回车关闭窗口，到 https://www.python.org/downloads/macos/ 下载安装，装好后再双击本文件。'
  while [ -z "$PY" ]; do
    _lh_in=""
    read -r -p '> ' _lh_in || break
    # Trim surrounding spaces, then surrounding quotes. Terminal escapes characters in dragged
    # paths with a backslash ("My\ Python"), so backslash escapes are removed.
    _lh_in="${_lh_in#"${_lh_in%%[![:space:]]*}"}"
    _lh_in="${_lh_in%"${_lh_in##*[![:space:]]}"}"
    case "$_lh_in" in
      \"*\"|\'*\') _lh_in="${_lh_in:1:${#_lh_in}-2}" ;;
      *) _lh_in="$(printf '%s' "$_lh_in" | sed 's/\\\(.\)/\1/g')" ;;
    esac
    [ -z "$_lh_in" ] && break
    _lh_try "$_lh_in"
    if [ -n "$PY" ]; then
      printf '%s\n' "$PY" > "$_lh_here/python_path.txt"
    else
      echo '这个位置不是可用的 Python 3.10 或更高版本。请再拖入一次后按回车，或直接按回车退出。'
    fi
  done
fi
unset _lh_c _lh_in
