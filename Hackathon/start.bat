@echo off
echo ========================================
echo   NEXUS - One-Click Launcher
echo ========================================
echo.
echo [1/1] Starting Unified Server on :8000 ...
echo (FastAPI is serving both API and Frontend)
echo.

:: Kill any existing uvicorn/python on 8000
taskkill /F /IM python.exe /T 2>nul
taskkill /F /IM uvicorn.exe /T 2>nul

timeout /t 1 /nobreak >nul

:: Start uvicorn in a new window (WITHOUT --reload to avoid Python 3.14 crashes)
start "NEXUS Server" cmd /k "cd /d %~dp0 && python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000"

timeout /t 5 /nobreak >nul

echo.
echo ✅ NEXUS is running!
echo.
echo   🔗 App: http://localhost:8000/index.html
echo   📚 API: http://localhost:8000/api/docs
echo.
echo Opening browser...
start "" "http://localhost:8000/index.html"

pause
