@echo off
setlocal enabledelayedexpansion

:menu
cls
echo ========================================
echo   Bulk Data Processor - Control Panel
echo ========================================
echo.
echo   [1] Start All
echo   [2] Stop All
echo   [3] Restart All
echo   [4] Status
echo   [5] Setup
echo   [6] System Metrics
echo   [7] Auto-Scaling Config
echo   [0] Exit
echo.
echo ========================================
set /p choice="Chon [0-7]: "

if "%choice%"=="1" goto start_all
if "%choice%"=="2" goto stop_all
if "%choice%"=="3" goto restart_all
if "%choice%"=="4" goto status
if "%choice%"=="5" goto setup
if "%choice%"=="6" goto metrics
if "%choice%"=="7" goto autoscaling
if "%choice%"=="0" goto exit
echo Lua chon khong hop le!
timeout /t 2 /nobreak > nul
goto menu

:start_all
echo.
echo [Starting] Docker containers...
docker-compose up -d
echo [Starting] Waiting for services...
timeout /t 5 /nobreak > nul
echo [Starting] Backend and Frontend...
start "BDP-Backend" cmd /c "title BDP-Backend && npm run start:dev"
start "BDP-Frontend" cmd /c "title BDP-Frontend && cd client && npm run dev"
echo.
echo ========================================
echo   Started! Backend :3000, Frontend :3001
echo ========================================
pause
goto menu

:stop_all
echo.
echo [Stopping] Backend and Frontend windows...
taskkill /FI "WINDOWTITLE eq BDP-Backend*" /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq BDP-Frontend*" /F >nul 2>&1
echo [Stopping] Node.js processes...
taskkill /F /IM node.exe >nul 2>&1
echo [Stopping] Clearing Redis queue...
docker exec bulk_processor_redis redis-cli FLUSHDB >nul 2>&1
echo [Stopping] Docker containers...
docker-compose down
echo.
echo ========================================
echo   All services stopped!
echo ========================================
pause
goto menu

:restart_all
echo.
echo [Restarting] Stopping all services...
taskkill /FI "WINDOWTITLE eq BDP-Backend*" /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq BDP-Frontend*" /F >nul 2>&1
taskkill /F /IM node.exe >nul 2>&1
docker exec bulk_processor_redis redis-cli FLUSHDB >nul 2>&1
docker-compose down
echo [Restarting] Starting Docker...
docker-compose up -d
timeout /t 5 /nobreak > nul
echo [Restarting] Starting Backend and Frontend...
start "BDP-Backend" cmd /c "title BDP-Backend && npm run start:dev"
start "BDP-Frontend" cmd /c "title BDP-Frontend && cd client && npm run dev"
echo.
echo ========================================
echo   Restarted! Backend :3000, Frontend :3001
echo ========================================
pause
goto menu

:status
echo.
echo [Status] Docker containers:
docker-compose ps
echo.
echo [Status] Node processes:
tasklist /FI "IMAGENAME eq node.exe" 2>nul | find "node.exe" >nul
if %errorlevel%==0 (
    echo   Node.js: Running
) else (
    echo   Node.js: Not running
)
echo.
pause
goto menu

:setup
echo.
echo [Setup] Installing backend dependencies...
call npm.cmd install
echo [Setup] Installing frontend dependencies...
cd client && call npm.cmd install && cd ..
echo [Setup] Pulling Docker images...
docker-compose pull
if not exist ".env" (
    copy .env.example .env
    echo [Setup] Created .env from .env.example
)
echo.
echo ========================================
echo   Setup completed!
echo ========================================
pause
goto menu

:metrics
echo.
echo [Metrics] Fetching system metrics...
echo.
curl -s http://localhost:3000/system/metrics 2>nul
if %errorlevel% neq 0 (
    echo   Error: Backend not running or not reachable
) else (
    echo.
)
echo.
echo [Metrics] Auto-Scaling Status:
curl -s http://localhost:3000/system/auto-scaling 2>nul
if %errorlevel% neq 0 (
    echo   Error: Backend not running or not reachable
)
echo.
pause
goto menu

:autoscaling
cls
echo ========================================
echo   Auto-Scaling Configuration
echo ========================================
echo.
echo   Current Config:
curl -s http://localhost:3000/system/auto-scaling/state 2>nul || echo   (Backend not reachable)
echo.
echo ----------------------------------------
echo   [1] View Full Config
echo   [2] Enable Auto-Scaling
echo   [3] Disable Auto-Scaling
echo   [4] Force Scale Down
echo   [5] Force Scale Up
echo   [6] Set CPU High Threshold
echo   [7] Set CPU Low Threshold
echo   [8] Set Memory High Threshold
echo   [9] Set Memory Low Threshold
echo   [0] Back to Main Menu
echo.
echo ========================================
set /p aschoice="Chon [0-9]: "

if "%aschoice%"=="1" goto as_view
if "%aschoice%"=="2" goto as_enable
if "%aschoice%"=="3" goto as_disable
if "%aschoice%"=="4" goto as_down
if "%aschoice%"=="5" goto as_up
if "%aschoice%"=="6" goto as_cpu_high
if "%aschoice%"=="7" goto as_cpu_low
if "%aschoice%"=="8" goto as_memory_high
if "%aschoice%"=="9" goto as_memory_low
if "%aschoice%"=="0" goto menu
goto autoscaling

:as_view
echo.
curl -s http://localhost:3000/system/auto-scaling 2>nul || echo Error: Backend not reachable
echo.
pause
goto autoscaling

:as_enable
echo.
curl -s -X POST http://localhost:3000/system/auto-scaling/toggle -H "Content-Type: application/json" -d "{\"enabled\":true}" 2>nul || echo Error: Backend not reachable
echo.
echo Auto-Scaling ENABLED
pause
goto autoscaling

:as_disable
echo.
curl -s -X POST http://localhost:3000/system/auto-scaling/toggle -H "Content-Type: application/json" -d "{\"enabled\":false}" 2>nul || echo Error: Backend not reachable
echo.
echo Auto-Scaling DISABLED
pause
goto autoscaling

:as_down
echo.
curl -s -X POST http://localhost:3000/system/auto-scaling/force -H "Content-Type: application/json" -d "{\"action\":\"down\"}" 2>nul || echo Error: Backend not reachable
echo.
echo Forced Scale DOWN
pause
goto autoscaling

:as_up
echo.
curl -s -X POST http://localhost:3000/system/auto-scaling/force -H "Content-Type: application/json" -d "{\"action\":\"up\"}" 2>nul || echo Error: Backend not reachable
echo.
echo Forced Scale UP
pause
goto autoscaling

:as_cpu_high
echo.
echo   CPU High: Giam tai khi CPU vuot nguong nay
set /p cpuhigh="Nhap CPU High threshold (%%): "
curl -s -X PATCH http://localhost:3000/system/auto-scaling/config -H "Content-Type: application/json" -d "{\"cpuHighThreshold\":%cpuhigh%}" 2>nul || echo Error: Backend not reachable
echo.
pause
goto autoscaling

:as_cpu_low
echo.
echo   CPU Low: Tang tai khi CPU duoi nguong nay
set /p cpulow="Nhap CPU Low threshold (%%): "
curl -s -X PATCH http://localhost:3000/system/auto-scaling/config -H "Content-Type: application/json" -d "{\"cpuLowThreshold\":%cpulow%}" 2>nul || echo Error: Backend not reachable
echo.
pause
goto autoscaling

:as_memory_high
echo.
echo   Memory High: Giam tai khi RAM vuot nguong nay
set /p memhigh="Nhap Memory High threshold (%%): "
curl -s -X PATCH http://localhost:3000/system/auto-scaling/config -H "Content-Type: application/json" -d "{\"memoryHighThreshold\":%memhigh%}" 2>nul || echo Error: Backend not reachable
echo.
pause
goto autoscaling

:as_memory_low
echo.
echo   Memory Low: Tang tai khi RAM duoi nguong nay
set /p memlow="Nhap Memory Low threshold (%%): "
curl -s -X PATCH http://localhost:3000/system/auto-scaling/config -H "Content-Type: application/json" -d "{\"memoryLowThreshold\":%memlow%}" 2>nul || echo Error: Backend not reachable
echo.
pause
goto autoscaling

:exit
echo Bye!
exit /b 0
