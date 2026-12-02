@echo off
setlocal
cd /d "%~dp0"
title Confiar certificado Print Bridge

echo.
echo Esto instala el certificado de Print Bridge en Windows
echo para que el portal staff (Vercel) pueda imprimir.
echo.

if not exist ".certs\cert.pem" (
    echo Primero arranca INSTALAR.bat o INICIO.bat una vez
    echo para que se cree el certificado, y luego ejecuta este archivo.
    pause
    exit /b 1
)

echo Acepta el aviso de seguridad de Windows si aparece.
echo.
certutil -addstore -f -user Root ".certs\cert.pem"
if errorlevel 1 (
    echo.
    echo Si pidio administrador, clic derecho en este archivo
    echo - Ejecutar como administrador.
    pause
    exit /b 1
)

echo.
echo Listo. Cierra Chrome o Edge POR COMPLETO
echo (todas las ventanas) y vuelve a:
echo   https://loyalty-staff.vercel.app
echo.
pause
