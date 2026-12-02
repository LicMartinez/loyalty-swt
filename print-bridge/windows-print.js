/**
 * Impresión a impresoras ya instaladas en Windows (spooler + puertos TCP/IP).
 */
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const LIST_PS = `
$ErrorActionPreference = 'SilentlyContinue'
$ports = @{}
Get-CimInstance Win32_TCPIPPrinterPort | ForEach-Object {
  if ($_.Name -and $_.HostAddress) { $ports[$_.Name] = $_.HostAddress }
}
$items = @(Get-Printer | ForEach-Object {
  $hostAddr = $ports[$_.PortName]
  if (-not $hostAddr -and $_.PortName -match '^\\d{1,3}(\\.\\d{1,3}){3}$') { $hostAddr = $_.PortName }
  if (-not $hostAddr -and $_.PortName -match '^IP_(.+)$') { $hostAddr = $Matches[1] }
  [pscustomobject]@{
    name = $_.Name
    status = [string]$_.PrinterStatus
    portName = $_.PortName
    driver = $_.DriverName
    hostAddress = $hostAddr
  }
})
if ($items.Count -eq 0) { '[]' } else { $items | ConvertTo-Json -Compress }
`;

function runPowerShell(args, timeout = 20000) {
    return new Promise((resolve, reject) => {
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args], {
            windowsHide: true,
            timeout,
            maxBuffer: 2 * 1024 * 1024,
        }, (err, stdout, stderr) => {
            if (err) {
                const detail = (stderr || err.message || '').trim();
                reject(new Error(detail || 'PowerShell fallo'));
                return;
            }
            resolve((stdout || '').trim());
        });
    });
}

function normalizeList(parsed) {
    if (!parsed) return [];
    return Array.isArray(parsed) ? parsed : [parsed];
}

async function listWindowsPrinters() {
    if (process.platform !== 'win32') {
        return [];
    }
    const stdout = await runPowerShell(['-Command', LIST_PS]);
    if (!stdout) return [];
    try {
        return normalizeList(JSON.parse(stdout)).map((p) => ({
            name: p.name,
            status: p.status || '',
            portName: p.portName || '',
            driver: p.driver || '',
            hostAddress: p.hostAddress || null,
        })).filter((p) => p.name);
    } catch (err) {
        throw new Error(`No se pudo leer la lista de impresoras: ${err.message}`);
    }
}

async function printRawToWindowsPrinter(printerName, data) {
    if (process.platform !== 'win32') {
        throw new Error('La impresion por nombre de Windows solo funciona en Windows');
    }
    if (!printerName) throw new Error('Falta el nombre de la impresora de Windows');

    const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'latin1');
    const tmp = path.join(os.tmpdir(), `loyalty-print-${Date.now()}-${process.pid}.bin`);
    fs.writeFileSync(tmp, buf);

    const script = path.join(__dirname, 'print-raw.ps1');
    try {
        await runPowerShell(['-File', script, '-PrinterName', printerName, '-FilePath', tmp], 30000);
    } finally {
        fs.unlink(tmp, () => {});
    }
}

function findListedPrinter(listed, printerName) {
    const needle = String(printerName || '').toLowerCase();
    return (listed || []).find((p) => String(p.name || '').toLowerCase() === needle) || null;
}

module.exports = {
    listWindowsPrinters,
    printRawToWindowsPrinter,
    findListedPrinter,
};
