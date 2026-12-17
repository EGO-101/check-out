@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 22 yoki yangirog'i kerak. & pause & exit /b 1)
node preview-checker.mjs site --lan
pause
