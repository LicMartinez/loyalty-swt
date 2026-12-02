/**
 * Impresión a impresoras ya instaladas en Windows (spooler RAW).
 */
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const LIST_PS = `
$ErrorActionPreference = 'SilentlyContinue'
$items = @(Get-CimInstance Win32_Printer | ForEach-Object {
  $hostAddr = $null
  if ($_.PortName -match '^\\d{1,3}(\\.\\d{1,3}){3}$') { $hostAddr = $_.PortName }
  elseif ($_.PortName -match '^IP_(.+)$') { $hostAddr = $Matches[1] }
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

const LIST_TTL_MS = 45000;
let listCache = { at: 0, printers: null };
let listInFlight = null;

function runFile(cmd, args, timeout = 8000) {
    return new Promise((resolve, reject) => {
        execFile(cmd, args, {
            windowsHide: true,
            timeout,
            maxBuffer: 2 * 1024 * 1024,
        }, (err, stdout, stderr) => {
            if (err) {
                const detail = ((stderr || '') + ' ' + (err.message || '')).trim();
                reject(new Error(detail || `${cmd} fallo`));
                return;
            }
            resolve((stdout || '').trim());
        });
    });
}

function runPowerShell(args, timeout = 12000) {
    return runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args], timeout);
}

function normalizeList(parsed) {
    if (!parsed) return [];
    return Array.isArray(parsed) ? parsed : [parsed];
}

async function listWindowsPrinters(force = false) {
    if (process.platform !== 'win32') return [];
    const now = Date.now();
    if (!force && listCache.printers && (now - listCache.at) < LIST_TTL_MS) {
        return listCache.printers;
    }
    if (listInFlight) return listInFlight;

    listInFlight = (async () => {
        const stdout = await runPowerShell(['-Command', LIST_PS], 12000);
        const printers = stdout
            ? normalizeList(JSON.parse(stdout)).map((p) => ({
                name: p.name,
                status: p.status || '',
                portName: p.portName || '',
                driver: p.driver || '',
                hostAddress: p.hostAddress || null,
            })).filter((p) => p.name)
            : [];
        listCache = { at: Date.now(), printers };
        return printers;
    })();

    try {
        return await listInFlight;
    } catch (err) {
        if (listCache.printers) return listCache.printers;
        throw new Error(`No se pudo leer la lista de impresoras: ${err.message}`);
    } finally {
        listInFlight = null;
    }
}

function cscPath() {
    const candidates = [
        path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
        path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
    ];
    return candidates.find((p) => fs.existsSync(p)) || null;
}

let compilePromise = null;
function ensureRawExe() {
    const exe = path.join(__dirname, 'print-raw.exe');
    const src = path.join(__dirname, 'print-raw.cs');
    if (fs.existsSync(exe)) return Promise.resolve(exe);
    if (!fs.existsSync(src)) return Promise.resolve(null);
    const csc = cscPath();
    if (!csc) return Promise.resolve(null);
    if (compilePromise) return compilePromise;
    compilePromise = runFile(csc, ['/nologo', `/out:${exe}`, src], 20000)
        .then(() => exe)
        .catch(() => null)
        .finally(() => { compilePromise = null; });
    return compilePromise;
}

async function printRawToWindowsPrinter(printerName, data) {
    if (process.platform !== 'win32') {
        throw new Error('La impresion por nombre de Windows solo funciona en Windows');
    }
    if (!printerName) throw new Error('Falta el nombre de la impresora de Windows');

    const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'latin1');
    const tmp = path.join(os.tmpdir(), `loyalty-print-${Date.now()}-${process.pid}.bin`);
    fs.writeFileSync(tmp, buf);

    try {
        const exe = await ensureRawExe();
        if (exe && fs.existsSync(exe)) {
            await runFile(exe, [printerName, tmp], 8000);
            return;
        }
        const script = path.join(__dirname, 'print-raw.ps1');
        await runPowerShell(['-File', script, '-PrinterName', printerName, '-FilePath', tmp], 15000);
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
    warmRawPrinter: () => ensureRawExe(),
};
