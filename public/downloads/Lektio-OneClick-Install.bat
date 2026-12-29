@echo off
chcp 65001 >nul
setlocal

set "TARGET=C:\LektioExt"
set "URL=https://lektio.top/downloads/Lektio-Companion-latest.zip"
set "ZIP=%TEMP%\lektio-ext-latest.zip"

echo 正在下载最新 Lektio 浏览器扩展...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri '%URL%' -OutFile '%ZIP%' -UseBasicParsing; if (-not (Test-Path '%TARGET%')) { New-Item -ItemType Directory -Path '%TARGET%' -Force | Out-Null } else { Remove-Item '%TARGET%\*' -Recurse -Force -ErrorAction SilentlyContinue }; Expand-Archive -Path '%ZIP%' -DestinationPath '%TARGET%' -Force; Remove-Item '%ZIP%' -Force -ErrorAction SilentlyContinue"

if errorlevel 1 (
    echo.
    echo [失败] 下载或解压失败，请检查网络连接后重试。
    echo 下载地址: %URL%
    pause
    exit /b 1
)

echo.
echo [完成] 已更新到固定目录: %TARGET%
echo 正在自动打开浏览器扩展管理页...

set "BROWSER="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"

if defined BROWSER (
    start "" "%BROWSER%" "chrome://extensions"
) else (
    start "" msedge "edge://extensions"
)

echo.
echo 最后一步（只需点一下）:
echo - 第一次安装: 开启右上角「开发者模式」，点「加载已解压的扩展程序」，选 C:\LektioExt
echo - 以后每次更新: 点 Lektio 卡片右下角的刷新按钮即可
echo.
pause
