#!/bin/bash
set -e

# Kill old processes
pkill -f "uvicorn backend.main" 2>/dev/null || true
pkill -f "next dev" 2>/dev/null || true

echo "Starting Backend API on port 8000..."
source backend/venv/bin/activate
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

echo "Starting Frontend Dashboard on port 3000..."
cd frontend
npm run dev &
FRONTEND_PID=$!

echo "======================================"
echo "NetScan is online!"
echo "Dashboard: http://localhost:3000"
echo "API Docs:  http://localhost:8000/docs"
echo "======================================"

trap "kill $BACKEND_PID $FRONTEND_PID; exit 0" INT TERM
wait $BACKEND_PID $FRONTEND_PID
