@echo off
title Tanglish Animated Caption Studio
cd /d "%~dp0"

echo ==================================================
echo   Tanglish Animated Caption Studio
echo ==================================================
echo.

if not exist "node_modules" (
  echo [Setup] Installing dependencies...
  set "npm_config_registry=https://registry.npmjs.org/"
  call npm run install:all
  if errorlevel 1 (
    echo [Error] Dependency installation failed.
    pause
    exit /b 1
  )
)

findstr /C:"your_gemini_api_key_here" "server\.env" >nul 2>&1
if %errorlevel%==0 (
  echo [Warning] GEMINI_API_KEY in server\.env is still the placeholder.
  echo           Edit server\.env to enable automatic Tamil transcription.
  echo.
)

echo Starting Backend (http://localhost:3001) and Frontend (http://localhost:5173)...
echo Press Ctrl+C in this window to stop both servers.
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:5173"
call npm run dev

pause
