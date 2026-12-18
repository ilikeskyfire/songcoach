@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title singalong - local preview
cd /d "%~dp0"

echo ============================================================
echo   singalong  /  "只对你有感觉"  本地预览
echo ============================================================
echo.

rem ---------- 1. 检查 Node.js ----------
where node >nul 2>nul
if errorlevel 1 goto err_node

for /f "tokens=*" %%v in ('node -v') do set "NODE_VERSION=%%v"
node -e "const v=process.versions.node.split('.').map(Number);process.exit(v[0]*1000+v[1]>=20009?0:1)"
if errorlevel 1 goto err_node_version
echo [1/4] Node.js !NODE_VERSION! 已就绪

rem ---------- 2. 检查 pnpm ----------
where pnpm >nul 2>nul
if not errorlevel 1 goto pnpm_ok

echo [2/4] 未检测到 pnpm，尝试自动启用 ...
where corepack >nul 2>nul
if errorlevel 1 goto pnpm_install
call corepack enable pnpm >nul 2>nul
call corepack prepare pnpm@10.12.4 --activate >nul 2>nul
where pnpm >nul 2>nul
if not errorlevel 1 goto pnpm_ok

:pnpm_install
echo [2/4] 改用 npm 全局安装 pnpm 10.12.4 ...
call npm install -g pnpm@10.12.4
if errorlevel 1 goto err_pnpm
where pnpm >nul 2>nul
if errorlevel 1 goto err_pnpm

:pnpm_ok
for /f "tokens=*" %%v in ('pnpm -v') do set "PNPM_VERSION=%%v"
echo [2/4] pnpm !PNPM_VERSION! 已就绪

rem ---------- 3. 安装依赖 ----------
if exist "node_modules\.pnpm" goto deps_ok

echo [3/4] 首次运行：安装依赖（需要联网，约 1-3 分钟）...
call pnpm install --frozen-lockfile
if errorlevel 1 goto err_install
echo [3/4] 依赖安装完成
goto build

:deps_ok
echo [3/4] 依赖已存在，跳过安装

rem ---------- 4. 构建 ----------
:build
if /i "%~1"=="rebuild" (
  if exist ".next" rmdir /s /q ".next"
)
if exist ".next\BUILD_ID" goto build_ok

echo [4/4] 首次运行：构建生产版本（约 1-2 分钟）...
call pnpm build
if errorlevel 1 goto err_build
echo [4/4] 构建完成
goto serve

:build_ok
echo [4/4] 已有构建产物，跳过构建（需要重建时运行：start-windows.bat rebuild）

rem ---------- 启动 ----------
:serve
echo.
echo ------------------------------------------------------------
echo   服务地址: http://localhost:3000
echo   停止方式: 关闭本窗口，或按 Ctrl+C
echo ------------------------------------------------------------
echo.

start "" cmd /c "timeout /t 3 >nul & start http://localhost:3000"
call pnpm start
if errorlevel 1 goto err_serve
goto end

rem ---------- 错误提示 ----------
:err_node
echo.
echo [错误] 未检测到 Node.js。
echo        请安装 Node.js 20.9 或更高版本（推荐 LTS）后重试：
echo        https://nodejs.org/zh-cn/download
echo        安装时保持默认选项，安装完成后重新双击本脚本。
goto fail

:err_node_version
echo.
echo [错误] 当前 Node.js 版本是 !NODE_VERSION!，本项目要求 20.9 及以上。
echo        请到 https://nodejs.org/zh-cn/download 安装新版 LTS 后重试。
goto fail

:err_pnpm
echo.
echo [错误] pnpm 自动安装失败。
echo        请以管理员身份打开命令提示符，手动执行：
echo            npm install -g pnpm@10.12.4
echo        然后重新双击本脚本。
goto fail

:err_install
echo.
echo [错误] 依赖安装失败。
echo        1) 确认网络可以访问 npm 源；国内网络可先执行：
echo           pnpm config set registry https://registry.npmmirror.com
echo        2) 确认 pnpm 为 10.x 版本：
echo           npm install -g pnpm@10.12.4
echo        3) 也可以删除 node_modules 文件夹后重新运行本脚本。
goto fail

:err_build
echo.
echo [错误] 构建失败，请把上方的报错信息发给开发者。
goto fail

:err_serve
echo.
echo [错误] 服务启动失败，常见原因是 3000 端口被占用。
echo        查看占用: netstat -ano ^| findstr :3000
echo        结束进程: taskkill /PID 进程号 /F
echo        修改端口: 在本目录执行  set PORT=8080  和  pnpm start
goto fail

:fail
echo.
echo 启动未完成。按任意键关闭窗口...
pause >nul
exit /b 1

:end
endlocal
