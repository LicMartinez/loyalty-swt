using System;
using System.IO;
using System.Runtime.InteropServices;

internal static class Program
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct DOCINFO
    {
        public string pDocName;
        public string pOutputFile;
        public string pDatatype;
    }

    [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefault);

    [DllImport("winspool.drv", SetLastError = true)]
    private static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool StartDocPrinter(IntPtr hPrinter, int level, ref DOCINFO pDocInfo);

    [DllImport("winspool.drv", SetLastError = true)]
    private static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", SetLastError = true)]
    private static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", SetLastError = true)]
    private static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", SetLastError = true)]
    private static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);

    private static int Main(string[] args)
    {
        if (args.Length < 2)
        {
            Console.Error.WriteLine("uso: print-raw.exe NOMBRE_IMPRESORA archivo.bin");
            return 2;
        }

        string printer = args[0];
        byte[] bytes = File.ReadAllBytes(args[1]);
        IntPtr hPrinter;
        if (!OpenPrinter(printer, out hPrinter, IntPtr.Zero))
        {
            Console.Error.WriteLine("OpenPrinter fallo Win32 " + Marshal.GetLastWin32Error());
            return 1;
        }

        IntPtr unmanaged = Marshal.AllocCoTaskMem(bytes.Length);
        try
        {
            Marshal.Copy(bytes, 0, unmanaged, bytes.Length);
            DOCINFO di = new DOCINFO();
            di.pDocName = "SW Loyalty";
            di.pDatatype = "RAW";
            if (!StartDocPrinter(hPrinter, 1, ref di))
            {
                Console.Error.WriteLine("StartDocPrinter fallo Win32 " + Marshal.GetLastWin32Error());
                return 1;
            }
            try
            {
                StartPagePrinter(hPrinter);
                int written;
                if (!WritePrinter(hPrinter, unmanaged, bytes.Length, out written))
                {
                    Console.Error.WriteLine("WritePrinter fallo Win32 " + Marshal.GetLastWin32Error());
                    return 1;
                }
                EndPagePrinter(hPrinter);
            }
            finally
            {
                EndDocPrinter(hPrinter);
            }
        }
        finally
        {
            Marshal.FreeCoTaskMem(unmanaged);
            ClosePrinter(hPrinter);
        }

        return 0;
    }
}
