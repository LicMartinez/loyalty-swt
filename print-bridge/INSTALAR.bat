@echo off
setlocal
cd /d "%~dp0"
title Print Bridge - instalacion

echo.
echo ============================================
echo  Print Bridge para el portal staff
echo  Esta PC no necesita Git ni el proyecto
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo Falta Node.js. En una PC en blanco hay que instalarlo UNA vez.
    echo.
    echo 1. Se abrira https://nodejs.org
    echo 2. Descarga "LTS" para Windows e instala con siguientes.
    echo 3. Cierra esta ventana y vuelve a ejecutar INSTALAR.bat
    echo.
    start https://nodejs.org/es/download
    pause
    exit /b 1
)

echo Node detectado:
node -v
echo.

echo Instalando dependencias locales (solo esta carpeta)...
call npm install --omit=dev
if errorlevel 1 (
    echo.
    echo npm install fallo. Revisa que Node.js se instalo completo
    echo e incluye npm. Luego ejecuta INSTALAR.bat otra vez.
    pause
    exit /b 1
)

echo.
echo Listo. Ahora se inicia Print Bridge.
echo DEJA ESTA VENTANA ABIERTA.
echo.
echo En Chrome o Edge de ESTA misma PC abre:
echo   https://127.0.0.1:4001
echo Acepta el aviso de certificado (Avanzado - continuar).
echo Debe verse: Print Bridge OK
echo.
echo Luego en el portal staff: Configurar impresoras - Windows - Usar.
echo.
timeout /t 4 >nul
start https://127.0.0.1:4001
node index.js
echo.
echo Print Bridge se detuvo.
pause
