@echo off
cd /d "%~dp0"
echo.
echo Print Bridge — deja esta ventana abierta.
echo Luego abre https://127.0.0.1:4001 y acepta el certificado.
echo.
node index.js
echo.
pause
