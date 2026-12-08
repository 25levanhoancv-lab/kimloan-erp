@echo off
powershell.exe -Sta -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\operate.ps1" Credentials
if errorlevel 1 pause
