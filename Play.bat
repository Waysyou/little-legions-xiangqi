@echo off
setlocal
cd /d "%~dp0"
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
