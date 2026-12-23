@echo off
cd /d "%~dp0.."
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-jobgo-public.ps1" %*
if errorlevel 1 (
  echo.
  echo JobGo public startup failed. Press any key to close.
  pause >nul
)
