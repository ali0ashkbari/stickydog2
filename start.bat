@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Install it from nodejs.org first. & pause & exit /b)
if not exist node_modules (call npm install || (pause & exit /b))
start "" "node_modules\electron\dist\electron.exe" .
