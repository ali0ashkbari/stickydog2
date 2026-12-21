@echo off
cd /d "%~dp0"
call npm install || (pause & exit /b)
call npm run build
echo Done. The portable exe is in the dist folder.
pause
