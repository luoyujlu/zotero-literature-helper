@echo off
chcp 65001 >nul <nul
setlocal
set PYTHONUTF8=1
rem Keep this file ASCII-only: cmd misreads UTF-8 text in batch files. Messages live in the .txt files.
call "%~dp0find_python.cmd" /ask
if not defined PY goto done
echo Python: %PY%
"%PY%" "%~dp0install_native.py" %*
:done
pause
