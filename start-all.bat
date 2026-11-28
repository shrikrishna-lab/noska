@echo off
cd /d "D:\company stuff\Noska V1.1"
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 5173,5174,5176 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
timeout /t 1 /nobreak >nul
start "Noska Main 5173" cmd /k "set VITE_HTTPS_KEY=D:\company stuff\Noska V1.1\.certs\app.noska.me-key.pem&& set VITE_HTTPS_CERT=D:\company stuff\Noska V1.1\.certs\app.noska.me.pem&& npm run dev"
start "Noska Workspace 5176" cmd /k "set VITE_HTTPS_KEY=D:\company stuff\Noska V1.1\.certs\app.noska.me-key.pem&& set VITE_HTTPS_CERT=D:\company stuff\Noska V1.1\.certs\app.noska.me.pem&& set VITE_TEST_MODE=true&& set VITE_SUPABASE_URL=http://127.0.0.1:59999&& set VITE_SUPABASE_ANON_KEY=test-anon-key-for-local&& npm run dev -- --port 5176"
cd /d "D:\company stuff\Noska V1.1\admin"
start "Noska Admin 5174" cmd /k "npm run dev"
