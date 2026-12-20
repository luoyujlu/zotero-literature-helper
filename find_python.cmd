@echo off
rem Sets PY to a real Python 3.10 or newer, or leaves it empty. Called by the other .cmd files.
rem   call find_python.cmd          search only
rem   call find_python.cmd /ask     search; if nothing is found, ask the user to drag python.exe in, and remember it
rem   call find_python.cmd "path"   check only this path (python.exe or its folder)
rem Search order: LITERATURE_HELPER_PYTHON, remembered python_path.txt, bundled python folder, py launcher,
rem PATH, Windows registry (where python.org and Anaconda installers record themselves), usual install folders.
rem Every candidate must run and report 3.10+. The Microsoft Store placeholder python.exe prints
rem "Python was not found" and exits 9009 when given arguments, so it fails this check by itself.
rem Keep this file ASCII-only: cmd misreads UTF-8 text in batch files. Chinese messages live in the .txt files.
rem Callers switch to code page 65001 first (with "<nul": chcp otherwise swallows redirected input).
rem The user's answer is read by PowerShell, which handles Chinese paths reliably.
set "PY="
set "PYFIND_ASK="
if /i "%~1"=="/ask" (set "PYFIND_ASK=1") else if not "%~1"=="" (call :try "%~1" & goto :eof)

if defined LITERATURE_HELPER_PYTHON call :try "%LITERATURE_HELPER_PYTHON%"
if defined PY goto :eof
if not exist "%~dp0python_path.txt" goto nosaved
for /f "usebackq delims=" %%L in ("%~dp0python_path.txt") do if not defined PY call :try "%%L"
if defined PY goto :eof
:nosaved
call :try "%~dp0python\python.exe"
if defined PY goto :eof
for /f "delims=" %%P in ('py -3 -c "import sys;print(sys.executable)" 2^>nul') do call :try "%%P"
if defined PY goto :eof
for /f "delims=" %%P in ('where python python3 2^>nul') do call :try "%%P"
if defined PY goto :eof

rem Registry (PEP 514): each install has an InstallPath key whose default value is its folder,
rem and often an ExecutablePath value. Works wherever the user chose to install.
for %%K in ("HKCU\Software\Python" "HKLM\Software\Python" "HKLM\Software\WOW6432Node\Python") do (
  for /f "tokens=2,*" %%A in ('reg query "%%~K" /s /v ExecutablePath 2^>nul ^| findstr /c:"REG_SZ"') do call :try "%%B"
  for /f "tokens=2,*" %%A in ('reg query "%%~K" /s /ve 2^>nul ^| findstr /c:"REG_SZ"') do call :try "%%B"
)
if defined PY goto :eof

rem Usual folders: python.org, Anaconda / Miniconda / Miniforge, Scoop, pyenv-win, uv.
for %%B in ("%LOCALAPPDATA%\Programs\Python" "%ProgramFiles%" "%ProgramFiles(x86)%" "C:\") do (
  for /d %%D in ("%%~B\Python3*") do call :try "%%~D"
)
if defined PY goto :eof
for %%D in ("%USERPROFILE%\anaconda3" "%USERPROFILE%\miniconda3" "%USERPROFILE%\miniforge3" "%USERPROFILE%\mambaforge" "%LOCALAPPDATA%\anaconda3" "%LOCALAPPDATA%\miniconda3" "%ProgramData%\anaconda3" "%ProgramData%\miniconda3" "%ProgramData%\miniforge3" "C:\Anaconda" "C:\Anaconda3" "C:\Miniconda3" "D:\Anaconda" "D:\Anaconda3" "D:\Miniconda3" "E:\Anaconda" "E:\Anaconda3" "%USERPROFILE%\scoop\apps\python\current") do call :try "%%~D"
if defined PY goto :eof
for /d %%D in ("%USERPROFILE%\.pyenv\pyenv-win\versions\3*" "%APPDATA%\uv\python\cpython-3*") do call :try "%%~D"
if defined PY goto :eof

if not defined PYFIND_ASK goto :eof
type "%~dp0python_missing.txt"
set "PYFIND_TMP=%TEMP%\literature_helper_python_answer.txt"
:ask
set "PYFIND_IN="
if exist "%PYFIND_TMP%" del "%PYFIND_TMP%"
rem Dragging a file in adds quotes when the path has spaces; they are trimmed here.
rem Read-Host for a person at the keyboard; plain stdin when input is redirected (Read-Host ignores it).
powershell -NoProfile -Command "if ([Console]::IsInputRedirected) { $a = (New-Object IO.StreamReader([Console]::OpenStandardInput(), (New-Object Text.UTF8Encoding $false))).ReadLine() } else { $a = Read-Host '>' }; if ($a -ne $null) { [IO.File]::WriteAllText($env:PYFIND_TMP, $a.Trim().Trim([char]34).Trim(), (New-Object Text.UTF8Encoding $false)) }"
if exist "%PYFIND_TMP%" for /f "usebackq delims=" %%L in ("%PYFIND_TMP%") do set "PYFIND_IN=%%L"
if exist "%PYFIND_TMP%" del "%PYFIND_TMP%"
if not defined PYFIND_IN goto :eof
call :try "%PYFIND_IN%"
if not defined PY (type "%~dp0python_rejected.txt" & goto ask)
rem Let Python write the remembered path, so any characters in it are saved as UTF-8.
"%PY%" -c "import sys;open(sys.argv[1],'w',encoding='utf-8').write(sys.argv[2]+'\n')" "%~dp0python_path.txt" "%PY%"
goto :eof

:try
if defined PY goto :eof
if "%~1"=="" goto :eof
if exist "%~1\python.exe" (call :try "%~1\python.exe" & goto :eof)
if not exist "%~1" goto :eof
rem Skip folders. (Do not use `if exist "path\"`: it is also true for some file paths.)
set "PYFIND_ATTR=%~a1"
if /i "%PYFIND_ATTR:~0,1%"=="d" goto :eof
"%~1" -c "import sys;sys.exit(0 if sys.version_info>=(3,10) else 1)" >nul 2>nul || goto :eof
set "PY=%~f1"
goto :eof
