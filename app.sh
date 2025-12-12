#!/bin/bash

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

show_menu() {
    clear
    echo "========================================"
    echo "  Bulk Data Processor - Control Panel"
    echo "========================================"
    echo ""
    echo "  [1] Start All"
    echo "  [2] Stop All"
    echo "  [3] Restart All"
    echo "  [4] Status"
    echo "  [5] Setup"
    echo "  [6] System Metrics"
    echo "  [7] Auto-Scaling Config"
    echo "  [0] Exit"
    echo ""
    echo "========================================"
    read -p "Chon [0-7]: " choice
}

start_all() {
    echo ""
    echo -e "${BLUE}[Starting]${NC} Docker containers..."
    docker-compose up -d
    echo -e "${BLUE}[Starting]${NC} Waiting for services..."
    sleep 5
    echo -e "${BLUE}[Starting]${NC} Backend and Frontend..."
    nohup npm run start:dev > /tmp/bdp-backend.log 2>&1 &
    echo $! > /tmp/bdp-backend.pid
    cd client && nohup npm run dev > /tmp/bdp-frontend.log 2>&1 &
    echo $! > /tmp/bdp-frontend.pid
    cd ..
    echo ""
    echo "========================================"
    echo -e "  ${GREEN}Started!${NC} Backend :3000, Frontend :3001"
    echo "========================================"
    read -p "Press Enter to continue..."
}

stop_all() {
    echo ""
    echo -e "${YELLOW}[Stopping]${NC} Backend and Frontend..."
    [ -f /tmp/bdp-backend.pid ] && kill $(cat /tmp/bdp-backend.pid) 2>/dev/null && rm /tmp/bdp-backend.pid
    [ -f /tmp/bdp-frontend.pid ] && kill $(cat /tmp/bdp-frontend.pid) 2>/dev/null && rm /tmp/bdp-frontend.pid
    echo -e "${YELLOW}[Stopping]${NC} Node.js processes..."
    pkill -f "node.*start:dev" 2>/dev/null
    pkill -f "node.*vite" 2>/dev/null
    echo -e "${YELLOW}[Stopping]${NC} Clearing Redis queue..."
    docker exec bulk_processor_redis redis-cli FLUSHDB 2>/dev/null
    echo -e "${YELLOW}[Stopping]${NC} Docker containers..."
    docker-compose down
    echo ""
    echo "========================================"
    echo -e "  ${GREEN}All services stopped!${NC}"
    echo "========================================"
    read -p "Press Enter to continue..."
}

restart_all() {
    echo ""
    echo -e "${YELLOW}[Restarting]${NC} Stopping all services..."
    [ -f /tmp/bdp-backend.pid ] && kill $(cat /tmp/bdp-backend.pid) 2>/dev/null && rm /tmp/bdp-backend.pid
    [ -f /tmp/bdp-frontend.pid ] && kill $(cat /tmp/bdp-frontend.pid) 2>/dev/null && rm /tmp/bdp-frontend.pid
    pkill -f "node.*start:dev" 2>/dev/null
    pkill -f "node.*vite" 2>/dev/null
    docker exec bulk_processor_redis redis-cli FLUSHDB 2>/dev/null
    docker-compose down
    echo -e "${BLUE}[Restarting]${NC} Starting Docker..."
    docker-compose up -d
    sleep 5
    echo -e "${BLUE}[Restarting]${NC} Starting Backend and Frontend..."
    nohup npm run start:dev > /tmp/bdp-backend.log 2>&1 &
    echo $! > /tmp/bdp-backend.pid
    cd client && nohup npm run dev > /tmp/bdp-frontend.log 2>&1 &
    echo $! > /tmp/bdp-frontend.pid
    cd ..
    echo ""
    echo "========================================"
    echo -e "  ${GREEN}Restarted!${NC} Backend :3000, Frontend :3001"
    echo "========================================"
    read -p "Press Enter to continue..."
}

show_status() {
    echo ""
    echo -e "${BLUE}[Status]${NC} Docker containers:"
    docker-compose ps
    echo ""
    echo -e "${BLUE}[Status]${NC} Node processes:"
    if pgrep -f "node" > /dev/null; then
        echo "  Node.js: Running"
        pgrep -fa "node" | grep -E "(start:dev|vite)" | head -5
    else
        echo "  Node.js: Not running"
    fi
    echo ""
    read -p "Press Enter to continue..."
}

setup() {
    echo ""
    echo -e "${BLUE}[Setup]${NC} Installing backend dependencies..."
    npm install
    echo -e "${BLUE}[Setup]${NC} Installing frontend dependencies..."
    cd client && npm install && cd ..
    echo -e "${BLUE}[Setup]${NC} Pulling Docker images..."
    docker-compose pull
    if [ ! -f ".env" ]; then
        cp .env.example .env
        echo -e "${GREEN}[Setup]${NC} Created .env from .env.example"
    fi
    echo ""
    echo "========================================"
    echo -e "  ${GREEN}Setup completed!${NC}"
    echo "========================================"
    read -p "Press Enter to continue..."
}

show_metrics() {
    echo ""
    echo -e "${BLUE}[Metrics]${NC} Fetching system metrics..."
    echo ""
    curl -s http://localhost:3000/system/metrics 2>/dev/null || echo "  Error: Backend not running or not reachable"
    echo ""
    echo -e "${BLUE}[Metrics]${NC} Auto-Scaling Status:"
    curl -s http://localhost:3000/system/auto-scaling 2>/dev/null || echo "  Error: Backend not running or not reachable"
    echo ""
    read -p "Press Enter to continue..."
}

autoscaling_menu() {
    while true; do
        clear
        echo "========================================"
        echo "  Auto-Scaling Configuration"
        echo "========================================"
        echo ""
        echo "  Current Config:"
        curl -s http://localhost:3000/system/auto-scaling/state 2>/dev/null || echo "  (Backend not reachable)"
        echo ""
        echo "----------------------------------------"
        echo "  [1] View Full Config"
        echo "  [2] Enable Auto-Scaling"
        echo "  [3] Disable Auto-Scaling"
        echo "  [4] Force Scale Down"
        echo "  [5] Force Scale Up"
        echo "  [6] Set CPU High Threshold"
        echo "  [7] Set CPU Low Threshold"
        echo "  [8] Set Memory High Threshold"
        echo "  [9] Set Memory Low Threshold"
        echo "  [0] Back to Main Menu"
        echo ""
        echo "========================================"
        read -p "Chon [0-9]: " aschoice

        case $aschoice in
            1)
                echo ""
                curl -s http://localhost:3000/system/auto-scaling 2>/dev/null || echo "Error: Backend not reachable"
                echo ""
                read -p "Press Enter to continue..."
                ;;
            2)
                echo ""
                curl -s -X POST http://localhost:3000/system/auto-scaling/toggle -H "Content-Type: application/json" -d '{"enabled":true}' 2>/dev/null || echo "Error: Backend not reachable"
                echo ""
                echo "Auto-Scaling ENABLED"
                read -p "Press Enter to continue..."
                ;;
            3)
                echo ""
                curl -s -X POST http://localhost:3000/system/auto-scaling/toggle -H "Content-Type: application/json" -d '{"enabled":false}' 2>/dev/null || echo "Error: Backend not reachable"
                echo ""
                echo "Auto-Scaling DISABLED"
                read -p "Press Enter to continue..."
                ;;
            4)
                echo ""
                curl -s -X POST http://localhost:3000/system/auto-scaling/force -H "Content-Type: application/json" -d '{"action":"down"}' 2>/dev/null || echo "Error: Backend not reachable"
                echo ""
                echo "Forced Scale DOWN"
                read -p "Press Enter to continue..."
                ;;
            5)
                echo ""
                curl -s -X POST http://localhost:3000/system/auto-scaling/force -H "Content-Type: application/json" -d '{"action":"up"}' 2>/dev/null || echo "Error: Backend not reachable"
                echo ""
                echo "Forced Scale UP"
                read -p "Press Enter to continue..."
                ;;
            6)
                echo ""
                echo "  CPU High: Giam tai khi CPU vuot nguong nay"
                read -p "Nhap CPU High threshold (%): " cpuhigh
                curl -s -X PATCH http://localhost:3000/system/auto-scaling/config -H "Content-Type: application/json" -d "{\"cpuHighThreshold\":$cpuhigh}" 2>/dev/null || echo "Error: Backend not reachable"
                echo ""
                read -p "Press Enter to continue..."
                ;;
            7)
                echo ""
                echo "  CPU Low: Tang tai khi CPU duoi nguong nay"
                read -p "Nhap CPU Low threshold (%): " cpulow
                curl -s -X PATCH http://localhost:3000/system/auto-scaling/config -H "Content-Type: application/json" -d "{\"cpuLowThreshold\":$cpulow}" 2>/dev/null || echo "Error: Backend not reachable"
                echo ""
                read -p "Press Enter to continue..."
                ;;
            8)
                echo ""
                echo "  Memory High: Giam tai khi RAM vuot nguong nay"
                read -p "Nhap Memory High threshold (%): " memhigh
                curl -s -X PATCH http://localhost:3000/system/auto-scaling/config -H "Content-Type: application/json" -d "{\"memoryHighThreshold\":$memhigh}" 2>/dev/null || echo "Error: Backend not reachable"
                echo ""
                read -p "Press Enter to continue..."
                ;;
            9)
                echo ""
                echo "  Memory Low: Tang tai khi RAM duoi nguong nay"
                read -p "Nhap Memory Low threshold (%): " memlow
                curl -s -X PATCH http://localhost:3000/system/auto-scaling/config -H "Content-Type: application/json" -d "{\"memoryLowThreshold\":$memlow}" 2>/dev/null || echo "Error: Backend not reachable"
                echo ""
                read -p "Press Enter to continue..."
                ;;
            0)
                return
                ;;
            *)
                echo "Lua chon khong hop le!"
                sleep 1
                ;;
        esac
    done
}

# Main loop
while true; do
    show_menu
    case $choice in
        1) start_all ;;
        2) stop_all ;;
        3) restart_all ;;
        4) show_status ;;
        5) setup ;;
        6) show_metrics ;;
        7) autoscaling_menu ;;
        0)
            echo "Bye!"
            exit 0
            ;;
        *)
            echo "Lua chon khong hop le!"
            sleep 1
            ;;
    esac
done
