@echo off
setlocal
cd /d "%~dp0"
title Print Bridge

where node >nul 2>&1
if errorlevel 1 (
    echo Falta Node.js. Ejecuta INSTALAR.bat primero.
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo Primera vez: instalando dependencias...
    call npm install --omit=dev
    if errorlevel 1 (
        echo Fallo npm install. Ejecuta INSTALAR.bat.
        pause
        exit /b 1
    )
)

echo.
echo Print Bridge — deja esta ventana abierta.
echo Abre https://127.0.0.1:4001 y acepta el certificado.
echo.
node index.js
echo.
pause
