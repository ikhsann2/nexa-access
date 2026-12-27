@echo off
title NEXA ACCESS - Buat admin
cd /d "%~dp0backend"
if not exist "..\.data\database-url" (echo Jalankan jalankan.bat dulu dan biarkan tetap terbuka. & pause & exit /b 1)
set /p DATABASE_URL=<"..\.data\database-url"
set /p EMAIL=Email admin: 
set /p NAMA=Nama admin: 
.venv\Scripts\python.exe -m app.cli create-admin "%EMAIL%" "%NAMA%"
pause
