@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "ROOT=%cd%"
set "PIDFILE=%ROOT%\.run\server.pid"
set "PORT=8787"

echo Stopping Trading Journal services...

if exist "%PIDFILE%" (
  for /f "usebackq delims=" %%p in ("%PIDFILE%") do (
    echo Killing PID %%p
    taskkill /PID %%p /F >nul 2>&1
  )
  del "%PIDFILE%" >nul 2>&1
)

for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr LISTENING') do (
  echo Killing process on port %PORT%: %%a
  taskkill /PID %%a /F >nul 2>&1
)

taskkill /FI "WINDOWTITLE eq TradingJournalAPI*" /F >nul 2>&1

echo Done.
timeout /t 2 >nul
endlocal
