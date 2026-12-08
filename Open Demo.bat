@echo off
setlocal
set "DEMO_URL=http://127.0.0.1:4173/"
cd /d "%~dp0Demo"

if not exist package.json (
  echo Demo folder was not found. Keep this launcher beside the Demo folder.
  pause
  exit /b 1
)

where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Node.js 22.5 or later is required to run the Demo.
  pause
  exit /b 1
)

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:4173/' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200 -and $r.Content.Contains('Manufacturing Inquiry Management')) { exit 0 } } catch {}; exit 1" >nul 2>&1
if errorlevel 1 (
  start "Manufacturing Inquiry Demo" /D "%~dp0Demo" cmd /k npm.cmd start
  powershell -NoProfile -Command "$ready = $false; for ($i = 0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:4173/' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200 -and $r.Content.Contains('Manufacturing Inquiry Management')) { $ready = $true; break } } catch {}; Start-Sleep -Seconds 1 }; if (-not $ready) { exit 1 }" >nul 2>&1
  if errorlevel 1 (
    echo The Demo did not start. Check the Manufacturing Inquiry Demo window.
    pause
    exit /b 1
  )
)

start "" "%DEMO_URL%"
endlocal
