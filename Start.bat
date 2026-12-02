@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "ROOT=%cd%"
set "VENV=%ROOT%\.venv"
set "PY=%VENV%\Scripts\python.exe"
set "PIDFILE=%ROOT%\.run\server.pid"
set "LOGFILE=%ROOT%\.run\server.log"
set "PORT=8787"
set "HOST=127.0.0.1"

if not exist "%ROOT%\.run" mkdir "%ROOT%\.run"
if not exist "%ROOT%\data" mkdir "%ROOT%\data"
if not exist "%ROOT%\uploads\trades" mkdir "%ROOT%\uploads\trades"

echo ========================================
echo  Trading Journal - Starting
echo ========================================

where python >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Python not found. Install Python 3.11+ and retry.
  pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node 20+ and retry.
  pause
  exit /b 1
)

if not exist "%PY%" (
  echo [1/4] Creating virtual environment...
  python -m venv "%VENV%"
  if errorlevel 1 (
    echo [ERROR] Failed to create venv.
    pause
    exit /b 1
  )
)

echo [2/4] Installing Python dependencies...
"%PY%" -m pip install --upgrade pip >nul 2>&1
"%PY%" -m pip install -r "%ROOT%\backend\requirements.txt"
if errorlevel 1 (
  echo [ERROR] pip install failed.
  pause
  exit /b 1
)

if not exist "%ROOT%\frontend\node_modules" (
  echo [3/4] Installing frontend dependencies...
  pushd "%ROOT%\frontend"
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    popd
    pause
    exit /b 1
  )
  popd
) else (
  echo [3/4] Frontend dependencies already present.
)

if not exist "%ROOT%\frontend\dist\index.html" (
  echo Building frontend...
  pushd "%ROOT%\frontend"
  call npm run build
  if errorlevel 1 (
    echo [ERROR] frontend build failed.
    popd
    pause
    exit /b 1
  )
  popd
) else (
  echo Frontend build found.
)

if exist "%PIDFILE%" (
  for /f "usebackq delims=" %%p in ("%PIDFILE%") do (
    tasklist /FI "PID eq %%p" 2>nul | find "%%p" >nul
    if not errorlevel 1 (
      echo Server already running with PID %%p
      start "" "http://%HOST%:%PORT%"
      exit /b 0
    )
  )
)

echo [4/4] Starting backend on http://%HOST%:%PORT% ...
if exist "%ROOT%\.env" (
  for /f "usebackq tokens=1,* delims==" %%a in ("%ROOT%\.env") do (
    if not "%%a"=="" if /I not "%%a"=="#" set "%%a=%%b"
  )
)

start "TradingJournalAPI" /MIN cmd /c ""%PY%" -m uvicorn app.main:app --app-dir "%ROOT%\backend" --host %HOST% --port %PORT% > "%LOGFILE%" 2>&1"

timeout /t 2 /nobreak >nul

for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr LISTENING') do (
  echo %%a > "%PIDFILE%"
  goto :opened
)

echo [WARN] Could not detect PID yet. Check %LOGFILE%
:opened
start "" "http://%HOST%:%PORT%"
echo.
echo Dashboard: http://%HOST%:%PORT%
echo API docs : http://%HOST%:%PORT%/docs
echo Log file : %LOGFILE%
echo Use Stop.bat to shut down.
echo.
pause
endlocal
