
@echo off
title CLIMATRON - Climate Intelligence System

cd /d "%~dp0"

echo ==========================================
echo          CLIMATRON
echo    GLOBAL CLIMATE MONITORING
echo ==========================================

echo.
echo Installing required packages...
python -m pip install -r requirements.txt

echo.
echo Starting CLIMATRON server...
echo.

start "" http://127.0.0.1:5000

python app.py

pause
