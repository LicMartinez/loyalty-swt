/**
 * Print Bridge — Servidor HTTPS local para impresión
 * Corre en la PC del local. El staff/iPad lo llama para enviar tickets.
 *
 * USO: node index.js   (o INICIO.bat en Windows)
 * Puerto: 4001 (o PRINT_BRIDGE_PORT)
 */

const https = require('https');
const net = require('net');
const fs = require('fs');
const path = require('path');
const { listWindowsPrinters, printRawToWindowsPrinter, findListedPrinter } = require('./windows-print');

const PORT = parseInt(process.env.PRINT_BRIDGE_PORT) || 4001;
const CERT_VERSION = '2';

function lanIps() {
    const os = require('os');
    const ips = [];
    for (const addrs of Object.values(os.networkInterfaces() || {})) {
        for (const i of addrs || []) {
            if (i.family === 'IPv4' && !i.internal) ips.push(i.address);
        }
    }
    return ips;
}

async function getCerts() {
    const certDir = path.join(__dirname, '.certs');
    const keyPath = path.join(certDir, 'key.pem');
    const certPath = path.join(certDir, 'cert.pem');
    const versionPath = path.join(certDir, 'version');
    const currentVersion = fs.existsSync(versionPath) ? fs.readFileSync(versionPath, 'utf8').trim() : '';

    if (fs.existsSync(keyPath) && fs.existsSync(certPath) && currentVersion === CERT_VERSION) {
        console.log('[cert] Usando certificado existente.');
        return { key: fs.readFileSync(keyPath, 'utf8'), cert: fs.readFileSync(certPath, 'utf8') };
    }

    if (!fs.existsSync(certDir)) fs.mkdirSync(certDir);

    const selfsigned = require('selfsigned');
    const altNames = [
        { type: 2, value: 'localhost' },
        { type: 2, value: 'printbridge.local' },
        { type: 7, ip: '127.0.0.1' },
        ...lanIps().map((ip) => ({ type: 7, ip })),
    ];
    const pems = await selfsigned.generate(
        [
            { name: 'commonName', value: 'localhost' },
            { name: 'organizationName', value: 'SW Loyalty Print Bridge' },
        ],
        {
            days: 3650,
            keySize: 2048,
            algorithm: 'sha256',
            extensions: [
                { name: 'basicConstraints', cA: true },
                {
                    name: 'subjectAltName',
                    altNames,
                },
            ],
        }
    );

    fs.writeFileSync(keyPath, pems.private);
    fs.writeFileSync(certPath, pems.cert);
    fs.writeFileSync(versionPath, CERT_VERSION);
    console.log('[cert] Certificado nuevo (localhost + 127.0.0.1). Ejecuta CONFIAR-CERTIFICADO.bat');
    return { key: pems.private, cert: pems.cert };
}

function sendToPrinter(ip, port, data) {
    return new Promise((resolve, reject) => {
        const client = new net.Socket();
        client.setTimeout(5000);
        const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'latin1');
        client.connect(port || 9100, ip, () => {
            client.write(payload, () => { client.end(); resolve(); });
        });
        client.on('error', err => { client.destroy(); reject(err); });
        client.on('timeout', () => { client.destroy(); reject(new Error('Timeout')); });
    });
}

function probeTcp(ip, port) {
    return new Promise((resolve, reject) => {
        const client = new net.Socket();
        client.setTimeout(4000);
        client.connect(port || 9100, ip, () => {
            client.end();
            resolve();
        });
        client.on('error', err => { client.destroy(); reject(err); });
        client.on('timeout', () => { client.destroy(); reject(new Error('Timeout al conectar con la impresora')); });
    });
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', c => { body += c; });
        req.on('end', () => resolve(body));
        req.on('error', reject);
    });
}

function json(res, status, payload) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(payload));
}

function pathnameOf(req) {
    return (req.url || '/').split('?')[0];
}

async function printToWindowsNamed(printerName, data, fallbackIp, fallbackPort) {
    const listed = process.platform === 'win32' ? await listWindowsPrinters() : [];
    const found = findListedPrinter(listed, printerName);
    const ip = fallbackIp || found?.hostAddress;
    const port = fallbackPort || 9100;

    if (ip) {
        try {
            await sendToPrinter(ip, port, data);
            return { via: 'tcp', ip, port, printerName: found?.name || printerName };
        } catch (tcpErr) {
            console.warn(`[windows] TCP ${ip}:${port} fallo (${tcpErr.message}), intento spooler RAW`);
        }
    }

    await printRawToWindowsPrinter(found?.name || printerName, data);
    return { via: 'spooler', printerName: found?.name || printerName, ip: ip || null };
}

async function main() {
    const certs = await getCerts();

    const server = https.createServer(certs, async (req, res) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Access-Control-Request-Private-Network');
        res.setHeader('Access-Control-Allow-Private-Network', 'true');
        res.setHeader('Access-Control-Allow-Local-Network', 'true');

        if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

        const pathname = pathnameOf(req);

        try {
            if (req.method === 'GET' && (pathname === '/windows-printers')) {
                const printers = await listWindowsPrinters();
                json(res, 200, { ok: true, platform: process.platform, printers });
                return;
            }

            if (req.method === 'GET') {
                json(res, 200, { status: 'Print Bridge OK', port: PORT, platform: process.platform });
                return;
            }

            if (req.method === 'POST' && pathname === '/probe') {
                const { ip, port } = JSON.parse((await readBody(req)) || '{}');
                if (!ip) {
                    json(res, 400, { error: 'IP requerida' });
                    return;
                }
                await probeTcp(ip, port);
                console.log(`[PROBE OK] ${ip}:${port || 9100}`);
                json(res, 200, { ok: true, ip, port: port || 9100 });
                return;
            }

            if (req.method === 'POST' && pathname === '/print-windows') {
                const { printerName, data, ip, port } = JSON.parse((await readBody(req)) || '{}');
                if (!printerName || data == null) {
                    json(res, 400, { error: 'printerName y data son requeridos' });
                    return;
                }
                const result = await printToWindowsNamed(printerName, data, ip, port);
                console.log(`[OK windows] → ${result.printerName} (${result.via}${result.ip ? ' ' + result.ip : ''})`);
                json(res, 200, { success: true, ...result });
                return;
            }

            if (req.method === 'POST' && pathname === '/print') {
                const { ip, port, data } = JSON.parse((await readBody(req)) || '{}');
                if (!ip || data == null) {
                    json(res, 400, { error: 'IP y datos requeridos' });
                    return;
                }
                await sendToPrinter(ip, port, data);
                console.log(`[OK] → ${ip}:${port || 9100}`);
                json(res, 200, { success: true });
                return;
            }

            json(res, 404, { error: 'Not found' });
        } catch (err) {
            console.error(`[ERR] ${err.message}`);
            json(res, 500, { error: err.message || 'Error de impresion' });
        }
    });

    server.listen(PORT, '0.0.0.0', () => {
        console.log(`\n🖨  Print Bridge HTTPS en puerto ${PORT}`);
        const os = require('os');
        Object.values(os.networkInterfaces()).flat()
            .filter(i => i.family === 'IPv4' && !i.internal)
            .forEach(i => console.log(`   iPad: https://${i.address}:${PORT}/`));
        console.log(`   Esta PC: https://127.0.0.1:${PORT}/  (acepta el certificado)`);
        console.log(`   Impresoras de Windows: GET /windows-printers\n`);
    });
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
