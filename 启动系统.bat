@echo off
chcp 65001 >nul
title 超市智能库存盘点系统
cd /d "%~dp0"

echo ============================================
echo   超市智能库存盘点系统  启动脚本
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js。
  echo        请先安装 Node.js 18 或更高版本：https://nodejs.org
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do echo 已检测到 Node.js %%v

if not exist "node_modules" (
  echo.
  echo 首次运行，正在安装依赖，请稍候...
  call npm install
  if errorlevel 1 (
    echo.
    echo [错误] 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

echo.
echo 正在启动服务：http://localhost:3000
echo 浏览器会自动打开，关闭本窗口即停止服务。
echo.

start "" /min cmd /c "timeout /t 2 >nul & explorer http://localhost:3000"

node server\app.js

echo.
echo 服务已停止。
pause