@echo off
cd /d %~dp0
where node >nul 2>nul
if errorlevel 1 goto nonode
if exist node_modules goto run
echo Installing packages for the first time...
call npm install
:run
echo Starting QueueLess at http://localhost:3000
start http://localhost:3000
call npm start
pause
exit /b 0
:nonode
echo Node.js is not installed. Install it from https://nodejs.org then run this file again.
pause
