@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Auditoria UI - Servidor Local

echo ==================================================
echo   Auditoria UI - Inicio rapido local
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js no esta instalado en este equipo.
    echo Descargalo gratis desde: https://nodejs.org ^(version LTS^)
    echo Luego vuelve a abrir este archivo.
    echo.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [1/3] Instalando dependencias por primera vez...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Fallo la instalacion de dependencias.
        pause
        exit /b 1
    )
    echo.
    echo [2/3] Descargando navegador Chromium para Playwright...
    call npx playwright install chromium
    if errorlevel 1 (
        echo [ERROR] Fallo la descarga de Chromium.
        pause
        exit /b 1
    )
)

if not exist "frontend\dist\index.html" (
    echo [3/3] Compilando interfaz web...
    call npm run build:frontend
    if errorlevel 1 (
        echo [ERROR] Fallo la compilacion de la interfaz web.
        pause
        exit /b 1
    )
)

echo.
echo Iniciando servidor en http://localhost:3001 ...
echo (No cierres esta ventana mientras uses la herramienta)
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3001"
call npm start

pause
