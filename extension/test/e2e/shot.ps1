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
# PrintWindow draws the window itself, so other windows on top of it don't end up in the picture.
# It draws the whole window rectangle; the crop keeps the frame without the invisible resize border.
$whole = New-Object Win+RECT
[Win]::GetWindowRect($h, [ref]$whole) | Out-Null
$frame = New-Object Win+RECT
[Win]::DwmGetWindowAttribute($h, 9, [ref]$frame, 16) | Out-Null
$full = New-Object System.Drawing.Bitmap ($whole.Right - $whole.Left), ($whole.Bottom - $whole.Top)
$g = [System.Drawing.Graphics]::FromImage($full)
$hdc = $g.GetHdc()
[Win]::PrintWindow($h, $hdc, 2) | Out-Null  # 2: PW_RENDERFULLCONTENT, needed for Chromium windows
$g.ReleaseHdc($hdc)
$g.Dispose()
$w = $frame.Right - $frame.Left; $ht = $frame.Bottom - $frame.Top
$crop = New-Object System.Drawing.Rectangle ($frame.Left - $whole.Left), ($frame.Top - $whole.Top), $w, $ht
$bmp = $full.Clone($crop, $full.PixelFormat)
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output "$Out ${w}x$ht"
