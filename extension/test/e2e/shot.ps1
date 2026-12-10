# Resizes or captures the VS Code window whose title contains -Title. Windows only.
param(
	[Parameter(Mandatory)] [string] $Title,
	[ValidateSet("resize", "capture")] [string] $Mode = "capture",
	[int] $Width = 1440,
	[int] $Height = 720,
	[string] $Out = ""
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Win {
	[StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
	[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
	[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
	[DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int ht, bool repaint);
	[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
	[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
	[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
	[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
}
"@
[Win]::SetProcessDPIAware() | Out-Null
$window = Get-Process | Where-Object { $_.MainWindowTitle -like "*$Title*" } | Select-Object -First 1
if (-not $window) { throw "No window titled *$Title*" }
$h = $window.MainWindowHandle
if ($Mode -eq "resize") {
	[Win]::ShowWindow($h, 9) | Out-Null  # restore, in case it opened maximized
	[Win]::MoveWindow($h, 40, 40, $Width, $Height, $true) | Out-Null
	[Win]::SetForegroundWindow($h) | Out-Null
	exit 0
}
# The frame without the invisible resize border.
$r = New-Object Win+RECT
[Win]::DwmGetWindowAttribute($h, 9, [ref]$r, 16) | Out-Null
$w = $r.Right - $r.Left; $ht = $r.Bottom - $r.Top
$bmp = New-Object System.Drawing.Bitmap $w, $ht
$g = [System.Drawing.Graphics]::FromImage($bmp)
[Win]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Milliseconds 300
$g.CopyFromScreen($r.Left, $r.Top, 0, 0, $bmp.Size)
$g.Dispose()
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output "$Out ${w}x$ht"
