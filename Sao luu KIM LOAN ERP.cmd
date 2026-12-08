@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\operate.ps1" Backup
if errorlevel 1 pause
