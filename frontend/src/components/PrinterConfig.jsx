import React, { useEffect, useState } from 'react';
import { Printer, Save, X, Wifi, Usb, Monitor, Plus, Trash2, CheckCircle, AlertTriangle, Laptop } from 'lucide-react';
import {
    getPrinterConfig,
    savePrinterConfig,
    printRedemptionTicket,
    checkPrintBridge,
    probePrinter,
    listWindowsPrinters,
    isWindowsDesktop,
    DEFAULT_BRIDGE_URL,
} from '../utils/printer';

const VIRTUAL_PRINTERS = /pdf|xps|onenote|fax|microsoft print/i;

const PrinterConfig = ({ onClose }) => {
    const [config, setConfig] = useState(getPrinterConfig());
    const [saved, setSaved] = useState(false);
    const [bridgeStatus, setBridgeStatus] = useState({ checking: false, ok: null, error: '', url: '' });
    const [windowsPrinters, setWindowsPrinters] = useState([]);
    const [testMsg, setTestMsg] = useState('');
    const isWindows = isWindowsDesktop();

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
                  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    const persist = (next = config) => {
        savePrinterConfig(next);
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    };

    const pingBridge = async (next = config) => {
        setBridgeStatus((s) => ({ ...s, checking: true }));
        const result = await checkPrintBridge(next);
        setBridgeStatus({ checking: false, ...result });
        if (result.ok && (next.method === 'windows' || isWindows)) {
            const listed = await listWindowsPrinters(next);
            if (listed.ok) setWindowsPrinters(listed.printers || []);
        }
        return result;
    };

    useEffect(() => {
        if (config.method === 'network' || config.method === 'windows') pingBridge(config);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [config.method, config.printBridgeUrl]);

    const setMethod = (method) => {
        const next = { ...config, method };
        if (method === 'windows') next.printBridgeUrl = DEFAULT_BRIDGE_URL;
        setConfig(next);
    };

    const handleSave = () => persist(config);

    const handleTestPrint = async (printerIndex) => {
        persist(config);
        setTestMsg('Probando…');
        const printer = (config.printers || [])[printerIndex];
        if (config.method === 'windows') {
            const bridge = await pingBridge(config);
            if (!bridge.ok) {
                setTestMsg(bridge.error);
                alert(`${bridge.error}\n\nEn esta PC Windows: doble clic en print-bridge\\INICIO.bat\nluego abre ${DEFAULT_BRIDGE_URL} y acepta el certificado.`);
                return;
            }
        }
        if (config.method === 'network') {
            const bridge = await pingBridge(config);
            if (!bridge.ok) {
                setTestMsg(bridge.error);
                alert(`${bridge.error}\n\nPrint Bridge debe estar en esta PC (${DEFAULT_BRIDGE_URL}), no en la IP de la impresora.`);
                return;
            }
            const probe = await probePrinter(config, printer);
            if (!probe.ok) {
                setTestMsg(probe.error);
                alert(probe.error);
                return;
            }
        }
        await printRedemptionTicket({
            customerName: 'Cliente de Prueba',
            perkName: 'Bebida Gratis',
            perkDescription: 'Ticket de prueba',
            redeemedAt: new Date().toISOString(),
            type: 'test',
        }, printerIndex, config);
        setTestMsg('Ticket de prueba enviado.');
    };

    const addPrinter = () => {
        const printers = [...(config.printers || []), {
            name: `Impresora ${(config.printers || []).length + 1}`,
            ip: '',
            port: 9100,
            role: 'bar',
            windowsName: '',
        }];
        setConfig({ ...config, printers });
    };

    const useWindowsPrinter = (winPrinter) => {
        const already = (config.printers || []).some(
            (p) => (p.windowsName || p.name) === winPrinter.name
        );
        if (already) return;
        const role = /cover|tiquete|boleto/i.test(winPrinter.name) ? 'cover' : 'bar';
        const printers = [...(config.printers || []), {
            name: winPrinter.name,
            windowsName: winPrinter.name,
            ip: winPrinter.hostAddress || '',
            port: 9100,
            role,
        }];
        const next = { ...config, printers, method: 'windows', printBridgeUrl: DEFAULT_BRIDGE_URL };
        setConfig(next);
        persist(next);
    };

    const removePrinter = (index) => {
        const printers = [...(config.printers || [])];
        printers.splice(index, 1);
        setConfig({ ...config, printers });
    };

    const updatePrinter = (index, field, value) => {
        const printers = [...(config.printers || [])];
        printers[index] = { ...printers[index], [field]: value };
        setConfig({ ...config, printers });
    };

    const methodBtn = (id, active, icon, label) => (
        <button
            type="button"
            onClick={() => setMethod(id)}
            style={{
                flex: 1, padding: '14px', borderRadius: '12px',
                border: `2px solid ${active ? 'var(--primary)' : 'var(--glass-border)'}`,
                background: active ? 'rgba(59,130,246,0.1)' : 'var(--surface-color)',
                color: 'var(--text-main)', cursor: 'pointer', textAlign: 'center', width: 'auto'
            }}
        >
            {icon}
            <div style={{ fontSize: '0.8rem' }}>{label}</div>
        </button>
    );

    const installed = windowsPrinters.filter((p) => !VIRTUAL_PRINTERS.test(p.name));
    const virtual = windowsPrinters.filter((p) => VIRTUAL_PRINTERS.test(p.name));
    const usedNames = new Set((config.printers || []).map((p) => p.windowsName || p.name));

    return (
        <div className="card animate-slide-up">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Printer size={20} /> Configurar Impresoras
                </h3>
                <button onClick={onClose} style={{ background: 'transparent', padding: '8px', width: 'auto', color: 'var(--text-muted)' }}>
                    <X size={20} />
                </button>
            </div>

            <div style={{ marginBottom: '16px' }}>
                <label className="text-muted" style={{ display: 'block', marginBottom: '8px', fontSize: '0.85rem' }}>Método de impresión</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {isWindows && methodBtn('windows', config.method === 'windows', <Laptop size={24} style={{ margin: '0 auto 6px', display: 'block' }} />, 'Windows')}
                    {methodBtn('browser', config.method === 'browser', <Monitor size={24} style={{ margin: '0 auto 6px', display: 'block' }} />, isWindows ? 'Diálogo' : 'Navegador')}
                    {!isIOS && methodBtn('serial', config.method === 'serial', <Usb size={24} style={{ margin: '0 auto 6px', display: 'block' }} />, 'USB Directo')}
                    {methodBtn('network', config.method === 'network', <Wifi size={24} style={{ margin: '0 auto 6px', display: 'block' }} />, 'Red (IP)')}
                </div>
            </div>

            {config.method === 'windows' && (
                <div style={{ marginBottom: '16px' }}>
                    <p className="text-muted" style={{ fontSize: '0.8rem', lineHeight: 1.45, marginBottom: 12 }}>
                        Elige la impresora ya instalada en esta PC (por ejemplo <strong>COVER</strong>).
                        No hace falta escribir IP ni puerto.
                    </p>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
                        {bridgeStatus.checking ? (
                            <span className="text-muted" style={{ fontSize: '0.8rem' }}>Buscando impresoras de Windows…</span>
                        ) : bridgeStatus.ok ? (
                            <span style={{ fontSize: '0.8rem', color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <CheckCircle size={14} /> Print Bridge listo
                            </span>
                        ) : (
                            <span style={{ fontSize: '0.8rem', color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <AlertTriangle size={14} /> {bridgeStatus.error || 'Print Bridge no responde'}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={() => pingBridge({ ...config, printBridgeUrl: DEFAULT_BRIDGE_URL })}
                            style={{ background: 'transparent', border: '1px solid var(--glass-border)', borderRadius: 8, padding: '4px 10px', cursor: 'pointer', color: 'var(--text-main)', width: 'auto', fontSize: '0.75rem' }}
                        >
                            Actualizar lista
                        </button>
                        <a href={DEFAULT_BRIDGE_URL} target="_blank" rel="noreferrer" style={{ fontSize: '0.75rem', color: 'var(--primary)' }}>
                            Aceptar certificado
                        </a>
                    </div>
                    {!bridgeStatus.ok && !bridgeStatus.checking && (
                        <p className="text-muted" style={{ fontSize: '0.75rem', marginBottom: 12, lineHeight: 1.45 }}>
                            Si en otra pestaña ya ves <code>Print Bridge OK</code>, el puente está bien:
                            Chrome bloquea el portal de internet hacia esta PC. Ejecuta
                            {' '}<code>CONFIAR-CERTIFICADO.bat</code>, cierra Chrome por completo y vuelve a entrar.
                            Si pide permiso de red local, acéptalo.
                        </p>
                    )}

                    <label className="text-muted" style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem' }}>
                        Instaladas en Windows
                    </label>
                    {installed.length === 0 && bridgeStatus.ok && (
                        <p className="text-muted" style={{ fontSize: '0.8rem', padding: '8px 0' }}>
                            No se encontraron impresoras. Revisa Configuración → Impresoras de Windows.
                        </p>
                    )}
                    {installed.map((wp) => (
                        <div key={wp.name} style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'var(--surface-color)', border: '1px solid var(--glass-border)', borderRadius: 10, padding: '10px 12px', marginBottom: 8 }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{wp.name}</div>
                                <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                                    {wp.hostAddress ? `TCP ${wp.hostAddress}` : wp.portName} {wp.status ? `· ${wp.status}` : ''}
                                </div>
                            </div>
                            {usedNames.has(wp.name) ? (
                                <span style={{ fontSize: '0.75rem', color: 'var(--success)' }}>En uso</span>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => useWindowsPrinter(wp)}
                                    style={{ background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', width: 'auto', fontSize: '0.8rem' }}
                                >
                                    Usar
                                </button>
                            )}
                        </div>
                    ))}
                    {virtual.length > 0 && (
                        <p className="text-muted" style={{ fontSize: '0.7rem', marginTop: 4 }}>
                            Se ocultan destinos virtuales ({virtual.map((v) => v.name).join(', ')}).
                        </p>
                    )}

                    <p className="text-muted" style={{ fontSize: '0.75rem', margin: '14px 0 10px' }}>
                        <strong>Barra:</strong> tragos y canjes en todas las de barra.{' '}
                        <strong>Cover:</strong> 1 sola impresión en esa impresora.
                    </p>
                    {(config.printers || []).map((printer, index) => (
                        <div key={index} style={{ background: 'var(--surface-color)', borderRadius: '10px', padding: '12px', marginBottom: '10px', border: '1px solid var(--glass-border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                <strong style={{ fontSize: '0.9rem' }}>{printer.windowsName || printer.name}</strong>
                                <button onClick={() => removePrinter(index)} style={{ background: 'transparent', padding: 4, width: 'auto', color: 'var(--text-muted)' }} title="Quitar">
                                    <Trash2 size={16} />
                                </button>
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                <select
                                    value={printer.windowsName || printer.name}
                                    onChange={(e) => {
                                        const wp = windowsPrinters.find((p) => p.name === e.target.value);
                                        const printers = [...(config.printers || [])];
                                        printers[index] = {
                                            ...printers[index],
                                            windowsName: e.target.value,
                                            name: e.target.value,
                                            ip: wp?.hostAddress || printers[index].ip,
                                        };
                                        setConfig({ ...config, printers });
                                    }}
                                    style={{ flex: 1, minWidth: 160, padding: 8, borderRadius: 8, border: '1px solid var(--glass-border)', background: 'var(--bg-color)', color: 'var(--text-main)', fontSize: '0.85rem' }}
                                >
                                    {(windowsPrinters.length ? windowsPrinters : [{ name: printer.windowsName || printer.name }]).map((p) => (
                                        <option key={p.name} value={p.name}>{p.name}</option>
                                    ))}
                                </select>
                                <select
                                    value={printer.role || 'bar'}
                                    onChange={(e) => updatePrinter(index, 'role', e.target.value)}
                                    style={{ minWidth: 150, padding: 8, borderRadius: 8, border: '1px solid var(--glass-border)', background: 'var(--bg-color)', color: 'var(--text-main)', fontSize: '0.85rem' }}
                                >
                                    <option value="bar">Barra (todas)</option>
                                    <option value="cover">Cover (exclusiva)</option>
                                </select>
                                <button
                                    type="button"
                                    onClick={() => handleTestPrint(index)}
                                    style={{ background: 'transparent', border: '1px solid var(--glass-border)', borderRadius: 8, padding: '8px 12px', cursor: 'pointer', color: 'var(--text-main)', width: 'auto' }}
                                    title="Probar"
                                >
                                    <Printer size={14} />
                                </button>
                            </div>
                        </div>
                    ))}
                    {testMsg && <p className="text-muted" style={{ fontSize: '0.8rem', marginTop: 4 }}>{testMsg}</p>}
                </div>
            )}

            {config.method === 'network' && (
                <div style={{ marginBottom: '16px' }}>
                    <div style={{ marginBottom: '12px' }}>
                        <label className="text-muted" style={{ display: 'block', marginBottom: '6px', fontSize: '0.8rem' }}>Print Bridge (esta PC, no la IP de la impresora)</label>
                        <input
                            type="text"
                            value={config.printBridgeUrl || ''}
                            onChange={e => setConfig({ ...config, printBridgeUrl: e.target.value })}
                            placeholder={DEFAULT_BRIDGE_URL}
                            style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--surface-color)', color: 'var(--text-main)', fontSize: '0.9rem' }}
                        />
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                            {bridgeStatus.checking ? (
                                <span className="text-muted" style={{ fontSize: '0.8rem' }}>Comprobando Print Bridge…</span>
                            ) : bridgeStatus.ok ? (
                                <span style={{ fontSize: '0.8rem', color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    <CheckCircle size={14} /> Print Bridge listo
                                </span>
                            ) : (
                                <span style={{ fontSize: '0.8rem', color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    <AlertTriangle size={14} /> {bridgeStatus.error || 'Print Bridge no responde'}
                                </span>
                            )}
                            <button
                                type="button"
                                onClick={() => pingBridge(config)}
                                style={{ background: 'transparent', border: '1px solid var(--glass-border)', borderRadius: 8, padding: '4px 10px', cursor: 'pointer', color: 'var(--text-main)', width: 'auto', fontSize: '0.75rem' }}
                            >
                                Reintentar
                            </button>
                            <a
                                href={config.printBridgeUrl || DEFAULT_BRIDGE_URL}
                                target="_blank"
                                rel="noreferrer"
                                style={{ fontSize: '0.75rem', color: 'var(--primary)' }}
                            >
                                Abrir y aceptar certificado
                            </a>
                        </div>
                        <p className="text-muted" style={{ fontSize: '0.75rem', marginTop: 8, lineHeight: 1.45 }}>
                            Print Bridge vive en <code>{DEFAULT_BRIDGE_URL}</code>. La IP <code>192.168.0.10</code> es la impresora, no el puente.
                            En Windows es más simple el método <strong>Windows</strong> y elegir COVER.
                        </p>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <label className="text-muted" style={{ fontSize: '0.85rem' }}>Impresoras IP</label>
                        <button
                            onClick={addPrinter}
                            style={{ background: 'transparent', border: '1px solid var(--primary)', color: 'var(--primary)', borderRadius: '8px', padding: '6px 12px', cursor: 'pointer', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 4, width: 'auto' }}
                        >
                            <Plus size={14} /> Agregar por IP
                        </button>
                    </div>
                    <p className="text-muted" style={{ fontSize: '0.75rem', marginBottom: 10 }}>
                        <strong>Barra:</strong> tragos y canjes — se imprimen en todas las de barra.{' '}
                        <strong>Cover:</strong> boletos de acceso — 1 sola impresión en esa impresora.
                    </p>

                    {(config.printers || []).length === 0 && (
                        <p className="text-muted" style={{ fontSize: '0.8rem', textAlign: 'center', padding: '16px' }}>
                            No hay impresoras configuradas. Haz clic en "Agregar por IP" para añadir una.
                        </p>
                    )}

                    {(config.printers || []).map((printer, index) => (
                        <div key={index} style={{ background: 'var(--surface-color)', borderRadius: '10px', padding: '12px', marginBottom: '10px', border: '1px solid var(--glass-border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                <input
                                    type="text"
                                    value={printer.name}
                                    onChange={e => updatePrinter(index, 'name', e.target.value)}
                                    placeholder="Nombre (ej. COVER)"
                                    style={{ background: 'transparent', border: 'none', color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.9rem', padding: 0, width: '60%' }}
                                />
                                <button
                                    onClick={() => removePrinter(index)}
                                    style={{ background: 'transparent', padding: '4px', width: 'auto', color: 'var(--text-muted)' }}
                                    title="Eliminar"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <input
                                    type="text"
                                    value={printer.ip}
                                    onChange={e => updatePrinter(index, 'ip', e.target.value)}
                                    placeholder="192.168.0.10"
                                    style={{ flex: 2, minWidth: 120, padding: '8px', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--bg-color)', color: 'var(--text-main)', fontSize: '0.85rem' }}
                                />
                                <input
                                    type="number"
                                    value={printer.port}
                                    onChange={e => updatePrinter(index, 'port', parseInt(e.target.value) || 9100)}
                                    style={{ width: 80, padding: '8px', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--bg-color)', color: 'var(--text-main)', fontSize: '0.85rem' }}
                                />
                                <select
                                    value={printer.role || 'bar'}
                                    onChange={e => updatePrinter(index, 'role', e.target.value)}
                                    style={{ flex: 1, minWidth: 140, padding: '8px', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--bg-color)', color: 'var(--text-main)', fontSize: '0.85rem' }}
                                >
                                    <option value="bar">Barra (todas)</option>
                                    <option value="cover">Cover (exclusiva)</option>
                                </select>
                                <button
                                    onClick={() => handleTestPrint(index)}
                                    style={{ background: 'transparent', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '8px 12px', cursor: 'pointer', color: 'var(--text-main)', width: 'auto' }}
                                    title="Probar impresora"
                                >
                                    <Printer size={14} />
                                </button>
                            </div>
                        </div>
                    ))}
                    {testMsg && config.method === 'network' && <p className="text-muted" style={{ fontSize: '0.8rem', marginTop: 4 }}>{testMsg}</p>}
                </div>
            )}

            {config.method === 'serial' && (
                <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: '16px' }}>
                    Al imprimir, el navegador te pedirá seleccionar el puerto USB de la impresora.
                    Requiere Chrome o Edge. La impresora debe estar conectada por USB.
                </p>
            )}

            {config.method === 'browser' && (
                <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: '16px', lineHeight: 1.45 }}>
                    {isIOS
                        ? 'Al redimir un beneficio, se mostrará el ticket y aparecerá el diálogo de impresión de iOS. Selecciona tu impresora AirPrint o guarda como PDF.'
                        : 'Se abre el diálogo de Windows. Elige COVER (u otra). En esta PC es más directo el método Windows: un clic en Usar y no vuelve a preguntar.'}
                </p>
            )}

            <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={handleSave} className="btn-primary" style={{ flex: 1 }}>
                    <Save size={16} /> {saved ? '¡Guardado!' : 'Guardar'}
                </button>
            </div>
        </div>
    );
};

export default PrinterConfig;
