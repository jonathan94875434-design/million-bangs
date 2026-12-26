@echo off
rem Windows: double-click to start a local web server and open the game.
rem (Mac: use start.command)
cd /d "%~dp0"
start "" "http://localhost:8771/"
where py >nul 2>nul
if %errorlevel%==0 (py -3 -m http.server 8771) else (python -m http.server 8771)
