param([int]$X, [int]$Y, [int]$Distance)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$signature = '[DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extraInfo);'
Add-Type -MemberDefinition $signature -Name NativeMouse -Namespace PyroTest
[System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point($X, $Y)
Start-Sleep -Milliseconds 150
[PyroTest.NativeMouse]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
for ($step = 1; $step -le 12; $step++) {
  $nextX = $X + [int]($Distance * $step / 12)
  [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point($nextX, $Y)
  Start-Sleep -Milliseconds 35
}
[PyroTest.NativeMouse]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
