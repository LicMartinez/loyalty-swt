param(
    [Parameter(Mandatory = $true)][string]$PrinterName,
    [Parameter(Mandatory = $true)][string]$FilePath
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $FilePath)) {
    throw "No existe el archivo de ticket: $FilePath"
}

if (-not ([System.Management.Automation.PSTypeName]'LoyaltyRawPrinter').Type) {
    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public class LoyaltyRawPrinter {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public class DOCINFOA {
        [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
    }

    [DllImport("winspool.drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true)]
    public static extern bool OpenPrinter([MarshalAs(UnmanagedType.LPStr)] string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

    [DllImport("winspool.drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);
}
"@
}

$bytes = [System.IO.File]::ReadAllBytes($FilePath)
$pUnmanagedBytes = [System.Runtime.InteropServices.Marshal]::AllocCoTaskMem($bytes.Length)
[System.Runtime.InteropServices.Marshal]::Copy($bytes, 0, $pUnmanagedBytes, $bytes.Length)

$hPrinter = [IntPtr]::Zero
if (-not [LoyaltyRawPrinter]::OpenPrinter($PrinterName, [ref]$hPrinter, [IntPtr]::Zero)) {
    $code = [System.Runtime.InteropServices.Marshal]::GetLastWin32Error()
    throw "No se pudo abrir la impresora '$PrinterName' (Win32 $code)"
}

try {
    $di = New-Object LoyaltyRawPrinter+DOCINFOA
    $di.pDocName = "SW Loyalty"
    $di.pDataType = "RAW"
    if (-not [LoyaltyRawPrinter]::StartDocPrinter($hPrinter, 1, $di)) {
        throw "StartDocPrinter fallo para '$PrinterName'"
    }
    try {
        [void][LoyaltyRawPrinter]::StartPagePrinter($hPrinter)
        $written = 0
        if (-not [LoyaltyRawPrinter]::WritePrinter($hPrinter, $pUnmanagedBytes, $bytes.Length, [ref]$written)) {
            throw "WritePrinter fallo para '$PrinterName'"
        }
        [void][LoyaltyRawPrinter]::EndPagePrinter($hPrinter)
    }
    finally {
        [void][LoyaltyRawPrinter]::EndDocPrinter($hPrinter)
    }
}
finally {
    [void][LoyaltyRawPrinter]::ClosePrinter($hPrinter)
    [System.Runtime.InteropServices.Marshal]::FreeCoTaskMem($pUnmanagedBytes)
}
