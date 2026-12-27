@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is missing. Install Node.js 22.12 or newer and reopen this window.
  pause
  exit /b 1
)
set APP_MODE=demo
set PORT=4000
set FRONTEND_URL=http://localhost:5173
if not exist node_modules (
  echo Installing locked project dependencies...
  call npm.cmd ci
  if errorlevel 1 (
    echo Installation failed. Check the internet connection and Node.js version.
    pause
    exit /b 1
  )
)
echo Open http://localhost:5173 after both servers start. Keep this window open.
call npm.cmd run dev
pause
