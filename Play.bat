@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0dist\index.html" (
  echo [!] dist\index.html not found.
  echo If you cloned the source repository, run "npm install && npm run build" first,
  echo or download a pre-built release package.
  pause
  exit /b 1
)
if exist "%~dp0runtime\node.exe" (
  "%~dp0runtime\node.exe" "%~dp0scripts\serve.mjs"
  exit /b
)
where node >nul 2>nul
if errorlevel 1 (
  if exist "C:\Program Files\nodejs\node.exe" (
    "C:\Program Files\nodejs\node.exe" "%~dp0scripts\serve.mjs"
  ) else (
    echo Node.js is required. Install it from https://nodejs.org and try again.
    pause
  )
) else (
  node "%~dp0scripts\serve.mjs"
)
