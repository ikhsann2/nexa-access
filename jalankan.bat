@echo off
title NEXA ACCESS
cd /d "%~dp0"
if exist nexa-access-paket.zip (
  echo Membuka berkas aplikasi...
  tar -xf nexa-access-paket.zip && del nexa-access-paket.zip
)
where node >nul 2>nul || (echo Node.js belum terpasang. Unduh di https://nodejs.org lalu coba lagi. & pause & exit /b 1)
node scripts\run.mjs
echo.
pause
