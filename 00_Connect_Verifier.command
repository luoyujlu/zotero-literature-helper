#!/bin/bash
cd -- "$(dirname -- "$0")" || exit 1
export PYTHONUTF8=1
source ./find_python.sh --ask
if [ -n "$PY" ]; then
  echo "Python: $PY"
  "$PY" "install_native.py" "$@"
fi
read -r -p '按回车关闭。'
