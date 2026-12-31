param(
  [switch]$Install,
  [switch]$Uninstall,
  [switch]$Configure,
  [switch]$SelfTest,
  [switch]$UiTest,
  [switch]$Portable,
  [string]$ConfigPath
)
# NOTE: keep this file ASCII-only. Windows PowerShell 5.1 reads BOM-less files with the
# ANSI code page, so non-ASCII characters would be garbled or break parsing.
# Chinese prompt text is produced by scripts/optimize-cli.mjs and exchanged as UTF-8 pipes.
$ErrorActionPreference = 'Stop'

$app = Split-Path -Parent $PSScriptRoot
$cli = Join-Path $PSScriptRoot 'optimize-cli.mjs'
$startupLauncher = Join-Path ([Environment]::GetFolderPath('Startup')) 'Prompt Lens.lnk'
$desktopLauncher = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Prompt Lens.lnk'
$legacyTaskName = 'PromptLens Companion'
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$runName = 'PromptLens'
$dataDir = Join-Path $env:APPDATA 'PromptLens'
if ($Portable) { $dataDir = Join-Path $app 'data' }
if (!$ConfigPath) { $ConfigPath = Join-Path $dataDir 'templates.json' }
$logPath = Join-Path $dataDir 'companion.log'
$codexProcessNames = @('ChatGPT', 'codex', 'OpenAI.Codex')
$powershellExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$launchArgs = "-NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`""
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

# ---------------------------------------------------------------- shared helpers

function Write-Log([string]$message) {
  # Never log prompt contents; only events and error messages.
  try {
    New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
    if ((Test-Path -LiteralPath $logPath) -and (Get-Item -LiteralPath $logPath).Length -gt 262144) {
      Move-Item -LiteralPath $logPath -Destination "$logPath.old" -Force
    }
    Add-Content -LiteralPath $logPath -Value ('{0:yyyy-MM-dd HH:mm:ss} {1}' -f (Get-Date), $message) -Encoding UTF8
  } catch { }
}

function Resolve-Node {
  $bundled = Join-Path $app 'runtime\node.exe'
  if (Test-Path -LiteralPath $bundled -PathType Leaf) { return $bundled }
  $command = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($command) { return $command.Source }
  $candidates = @()
  if ($env:ProgramFiles) { $candidates += Join-Path $env:ProgramFiles 'nodejs\node.exe' }
  if (${env:ProgramFiles(x86)}) { $candidates += Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe' }
  if ($env:LOCALAPPDATA) { $candidates += Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe' }
  foreach ($candidate in $candidates) { if (Test-Path -LiteralPath $candidate) { return $candidate } }
  return $null
}

function Invoke-NodeCli([string[]]$Arguments, [string]$Draft = '') {
  if (!$script:nodePath) { $script:nodePath = Resolve-Node }
  if (!$script:nodePath) { throw 'Node.js was not found. Install Node.js 20+ and make sure node.exe is on PATH.' }
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $script:nodePath
  $psi.Arguments = (($Arguments | ForEach-Object { '"' + ($_ -replace '"', '\"') + '"' }) -join ' ')
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = $utf8NoBom
  $psi.StandardErrorEncoding = $utf8NoBom
  $process = [System.Diagnostics.Process]::Start($psi)
  try {
    $stdout = $process.StandardOutput.ReadToEndAsync()
    $stderr = $process.StandardError.ReadToEndAsync()
    $bytes = $utf8NoBom.GetBytes($Draft)
    $write = $process.StandardInput.BaseStream.WriteAsync($bytes,0,$bytes.Length)
    if (!$write.Wait(5000)) { throw 'Input timed out.' }
    $process.StandardInput.Close()
    if (!$process.WaitForExit(10000)) { throw 'Optimizer timed out.' }
    if ($process.ExitCode -ne 0) { throw 'Optimizer failed. Check Node.js and template permissions.' }
    return $stdout.Result
  } finally {
    if (!$process.HasExited) { $process.Kill() }
    $process.Dispose()
  }
}

function Initialize-Config {
  # Creates the default file only when it is missing. Existing files are never rewritten or deleted.
  if (!(Test-Path -LiteralPath $ConfigPath)) { Invoke-NodeCli -Arguments @($cli, '--init-config', $ConfigPath) | Out-Null }
}

function Test-LensShortcut([string]$Path) {
  if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut($Path)
  return $link.TargetPath -eq $powershellExe -and $link.Arguments -eq $launchArgs
}

function Test-LensStartup {
  if (!(Test-Path -LiteralPath $runKey)) { return $false }
  $command = (Get-Item -LiteralPath $runKey).GetValue($runName)
  return $command -eq ("`"$powershellExe`" $launchArgs") -or $command -eq ("powershell.exe $launchArgs")
}

function Get-OptimizedText([string]$text) {
  $json = Invoke-NodeCli -Arguments @($cli, '--input', '-', '--output', '-', '--config', $ConfigPath) -Draft $text
  return ($json | ConvertFrom-Json)
}

function Remove-LegacyStartup {
  if (Test-LensShortcut $startupLauncher) { Remove-Item -LiteralPath $startupLauncher }
  try {
    if (Get-Command Get-ScheduledTask -ErrorAction SilentlyContinue) {
      $legacy = Get-ScheduledTask -TaskName $legacyTaskName -TaskPath '\' -ErrorAction SilentlyContinue
      if ($legacy -and $legacy.Actions.Count -eq 1 -and $legacy.Actions[0].Arguments -eq $launchArgs -and
          $legacy.Actions[0].Execute -in @('powershell.exe',$powershellExe)) {
        Unregister-ScheduledTask -InputObject $legacy -Confirm:$false
      }
    }
  } catch { Write-Host "Could not remove the legacy scheduled task '$legacyTaskName': $($_.Exception.Message)" }
}

function Stop-OtherInstances {
  $others = @(Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue | Where-Object {
      $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine -match ('(?i)\s-File\s+"?' + [regex]::Escape($PSCommandPath) + '"?(?:\s|$)') -and
      $_.SessionId -eq [Diagnostics.Process]::GetCurrentProcess().SessionId -and
      $_.CommandLine -notmatch '\s-(Install|Uninstall|Configure|SelfTest|UiTest|Portable)\b'
    })
  foreach ($other in $others) {
    Stop-Process -Id $other.ProcessId -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $other.ProcessId -Timeout 5 -ErrorAction SilentlyContinue
  }
  return $others.Count
}

. (Join-Path $PSScriptRoot 'tray.ps1')

# ---------------------------------------------------------------- command modes

if ($SelfTest) {
  # Headless checks of the Node bridge. No UI, hotkeys, clipboard or startup entries are touched.
  $tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ('promptlens-selftest-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tempDir | Out-Null
  $script:failures = 0
  function Assert-Check([bool]$condition, [string]$label) {
    if ($condition) { Write-Host "ok   - $label" } else { Write-Host "FAIL - $label"; $script:failures++ }
  }
  $zhPrefix = [string][char]0x4F60  # first character of the zh prompt prefix
  try {
    $ConfigPath = Join-Path $tempDir 'templates.json'
    Initialize-Config
    Assert-Check (Test-Path -LiteralPath $ConfigPath) 'init creates the default config'
    $sample = "fix this:`n    def f():`n        return 1"
    $result = Get-OptimizedText $sample
    Assert-Check ($result.text.EndsWith($sample)) 'indentation is preserved'
    Assert-Check ($result.text.StartsWith($zhPrefix) -and !$result.warning) 'default language is zh'
    $unicode = (-join [char[]]@(0x4F18, 0x5316)) + ' ' + [char]::ConvertFromUtf32(0x1F600)
    Assert-Check ((Get-OptimizedText $unicode).text.EndsWith($unicode)) 'unicode round-trip'
    [System.IO.File]::WriteAllText($ConfigPath, '{ broken', $utf8NoBom)
    $result = Get-OptimizedText 'hello'
    Assert-Check ([bool]$result.warning -and $result.text.EndsWith('hello')) 'broken config falls back with a warning'
    Assert-Check ([System.IO.File]::ReadAllText($ConfigPath) -eq '{ broken') 'broken config is not deleted'
    $legacy = '{"activeTemplate":"task","templates":{"task":{"name":"Task","instruction":"Clarify the goal, constraints, acceptance criteria, deliverables, and open questions."}}}'
    [System.IO.File]::WriteAllText($ConfigPath, $legacy, (New-Object System.Text.UTF8Encoding($true)))
    $result = Get-OptimizedText 'hello'
    Assert-Check (!$result.warning -and $result.text.StartsWith($zhPrefix)) 'legacy BOM config uses the built-in zh template'
    $long = ('x' * 90000) + $unicode
    Assert-Check ((Get-OptimizedText $long).text.EndsWith($long, [StringComparison]::Ordinal)) 'large pipe transfer'
  } catch {
    Write-Host "FAIL - unexpected error: $($_.Exception.Message)"; $script:failures++
  } finally {
    Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
  }
  if ($script:failures) { Write-Host "$($script:failures) self-test check(s) failed."; exit 1 }
  Write-Host 'Prompt Lens self-test passed.'
  exit 0
}

if ($Configure) {
  try { Initialize-Config } catch { Write-Host $_.Exception.Message }
  Start-Process notepad.exe -ArgumentList ('"' + $ConfigPath + '"')
  exit 0
}

if ($Uninstall) {
  Remove-LegacyStartup
  if (Test-LensShortcut $desktopLauncher) { Remove-Item -LiteralPath $desktopLauncher }
  if (Test-LensStartup) { Remove-ItemProperty -LiteralPath $runKey -Name $runName }
  $stopped = Stop-OtherInstances
  Write-Host "Prompt Lens removed from startup (stopped $stopped running instance(s)). Templates in $dataDir were kept."
  exit 0
}

if ($Install) {
  if (!(Resolve-Node)) { throw 'Install Node.js 20+ first.' }
  if ((Test-Path -LiteralPath $desktopLauncher) -and !(Test-LensShortcut $desktopLauncher)) {
    throw 'A different shortcut already uses Prompt Lens.lnk. No changes made.'
  }
  if ((Test-Path -LiteralPath $runKey) -and ((Get-Item -LiteralPath $runKey).GetValueNames() -contains $runName) -and !(Test-LensStartup)) {
    throw 'Another installation owns the PromptLens startup entry. No changes made.'
  }
  Initialize-Config
  Remove-LegacyStartup
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($desktopLauncher)
  $shortcut.TargetPath = $powershellExe
  $shortcut.Arguments = $launchArgs
  $shortcut.WorkingDirectory = $app
  $shortcut.WindowStyle = 7
  $shortcut.Save()
  # Single autostart mechanism: the per-user Run key (the Startup-folder shortcut is no longer used).
  if (!(Test-Path -LiteralPath $runKey)) { New-Item -Path $runKey | Out-Null }
  New-ItemProperty -Path $runKey -Name $runName -Value "`"$powershellExe`" $launchArgs" -PropertyType String -Force | Out-Null
  Stop-OtherInstances | Out-Null
  $child = Start-Process -FilePath $powershellExe -ArgumentList $launchArgs -WindowStyle Hidden -PassThru
  if ($child.WaitForExit(3000)) { throw 'Prompt Lens exited during startup. Check companion.log.' }
  Write-Host 'Installed. Prompt Lens is running now (tray icon) and will start automatically when you sign in.'
  exit 0
}

# ---------------------------------------------------------------- companion runtime

$mutexName = if ($UiTest) { "Local\LensTest-$PID" } else { 'Local\PromptLensCompanion' }
$mutex = New-Object System.Threading.Mutex($false, $mutexName)
$ownsMutex = $false
try { $ownsMutex = $mutex.WaitOne(0) } catch {
  # A previous instance was killed while holding the mutex; ownership passes to us.
  if ($_.Exception -is [System.Threading.AbandonedMutexException] -or $_.Exception.InnerException -is [System.Threading.AbandonedMutexException]) { $ownsMutex = $true } else { throw }
}
if (!$ownsMutex) {
  Add-Type -AssemblyName System.Windows.Forms
  [void][Windows.Forms.MessageBox]::Show('Prompt Lens is already running. Check the system tray.', 'Prompt Lens')
  exit 1
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing, UIAutomationClient, UIAutomationTypes, WindowsBase
Add-Type -ReferencedAssemblies System.Windows.Forms -WarningAction SilentlyContinue @'
using System;
using System.Windows.Forms;
public class LensKey : EventArgs { public int Id; }
public class PromptLensOverlay : Form {
  public event EventHandler<LensKey> Hotkey;
  protected override void WndProc(ref Message m) {
    if (m.Msg == 0x21) { m.Result = (IntPtr)3; return; } // MA_NOACTIVATE
    if (m.Msg == 0x312 && Hotkey != null) {
      Hotkey(this, new LensKey { Id = m.WParam.ToInt32() });
      return;
    }
    base.WndProc(ref m);
  }
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams { get { var cp = base.CreateParams; cp.ExStyle |= 0x08000000 | 0x00000080; return cp; } }
}
'@
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class PromptLensNative {
  [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr icon);
  [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);
  [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr hWnd, int id);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
'@
[void][PromptLensNative]::SetThreadDpiAwarenessContext([IntPtr](-4))
$script:previous = $null       # text before the last optimization
$script:lastOptimized = $null  # text we pasted, used to detect later edits
$script:busy = $false
$script:activeKey = $null
$script:tray = $null

function Show-Notice([string]$message, [string]$level = 'Info') {
  Write-Log "${level}: $message"
  if (!$script:tray) { return }
  if ($message.Length -gt 250) { $message = $message.Substring(0, 247) + '...' }
  $script:tray.BalloonTipTitle = 'Prompt Lens'
  $script:tray.BalloonTipText = $message
  $script:tray.BalloonTipIcon = [System.Windows.Forms.ToolTipIcon]$level
  $script:tray.ShowBalloonTip(4000)
}

function Test-ComposerGeometry($box,$bounds,$send) {
  if (!$send -or $box.IsEmpty -or $bounds.IsEmpty -or $send.IsEmpty) { return $false }
  # An inline message editor can have the whole transcript as its parent.
  # Do not pair it with the bottom toolbar or a button from a different pane.
  $gap = $send.Top - $box.Bottom
  return $send.Height -gt 0 -and $gap -ge -2 -and $gap -le $send.Height * 1.5 -and
    $send.Right -ge $box.Right - $send.Width -and $send.Right -le $box.Right + $send.Width -and
    $bounds.Bottom -ge $send.Bottom - 2 -and $bounds.Bottom -le $send.Bottom + $send.Height * 1.5
}

function Get-Composer {
  $window = [PromptLensNative]::GetForegroundWindow()
  if (!$window.ToInt64()) { return }
  [uint32]$processId = 0
  [void][PromptLensNative]::GetWindowThreadProcessId($window, [ref]$processId)
  $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
  if (!$process -or $codexProcessNames -notcontains $process.ProcessName) { return }
  if ($process.ProcessName -eq 'ChatGPT' -and $process.Path -notmatch '\\OpenAI\.Codex_[^\\]+\\app\\ChatGPT\.exe$') { return }
  $editor = [Windows.Automation.AutomationElement]::FocusedElement
  if (!$editor -or $editor.Current.ProcessId -ne $processId -or
      $editor.Current.ClassName -notmatch '(^| )ProseMirror( |$)' -or
      $editor.Current.IsPassword -or $editor.Current.IsOffscreen -or !$editor.Current.HasKeyboardFocus) { return }
  $parent = [Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($editor)
  if (!$parent) { return }
  $box = $editor.Current.BoundingRectangle
  $bounds = $parent.Current.BoundingRectangle
  if ($box.IsEmpty -or $bounds.IsEmpty -or $bounds.Bottom -le $box.Bottom) { return }
  $siblings = $parent.FindAll([Windows.Automation.TreeScope]::Descendants,
    [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::Edit))
  foreach ($other in $siblings) {
    if (!$other.Current.IsOffscreen -and $other.Current.ClassName -match '(^| )ProseMirror( |$)' -and
      ![Windows.Automation.Automation]::Compare($other,$editor)) { return }
  }
  # Reject unrelated web editors in embedded browser panes.
  $send = $null
  foreach ($control in $parent.FindAll([Windows.Automation.TreeScope]::Descendants,
    [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::Button))) {
    if ($control.Current.ClassName -match 'size-token-button-composer' -and !$control.Current.IsOffscreen) {
      $rect = $control.Current.BoundingRectangle
      if ((Test-ComposerGeometry $box $bounds $rect) -and (!$send -or $rect.Right -gt $send.Right)) { $send = $rect }
    }
  }
  if (!$send) { return }
  $pattern = $editor.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)
  if ($pattern.Current.IsReadOnly) { return }
  $windowBounds = [Windows.Automation.AutomationElement]::FromHandle($window).Current.BoundingRectangle
  if ($windowBounds.IsEmpty) { return }
  return @{
    Key = "$window/" + ($editor.GetRuntimeId() -join '.')
    WindowRight = $windowBounds.Right
    WindowTop = $windowBounds.Top
    Value = $pattern
    Bounds = $bounds
    Box = $box
    Send = $send
  }
}

function Get-Anchor($target) {
  $last = $target.Send
  if (!(Test-ComposerGeometry $target.Box $target.Bounds $last)) { return }
  $size = [int][Math]::Min(48.0, [Math]::Max(22.0, $last.Height * 0.78))
  $left = [int]($last.Right + $last.Height * 0.24)
  $top = [int]($last.Top + ($last.Height - $size) / 2)
  $screen = [Windows.Forms.Screen]::FromPoint([Drawing.Point]::new([int]$last.Left,[int]$last.Top)).WorkingArea
  if ($left + $size -gt $screen.Right -or $left + $size -gt $target.WindowRight) {
    $left = [int]($last.Right - $size)
    $top = [int]($target.Bounds.Top - $size - 4)
  }
  $anchor = [Drawing.Rectangle]::new($left,$top,$size,$size)
  if ($screen.Contains($anchor) -and $top -ge $target.WindowTop) { return $anchor }
}

function Set-RestoreState($original, $optimized, $key) {
  $script:previous = $original
  $script:lastOptimized = $optimized
  $script:restoreKey = $key
  if ($script:button) {
    $script:button.AccessibleName = if ($original) { $labels.back } else { $labels.star }
    $script:button.Invalidate()
  }
}

function Show-LensDialog($dialog) {
  try {
    Set-Shortcuts $false
    $form.Hide()
    return $dialog.ShowDialog() -eq 'OK'
  } finally {
    # Wait for the host to publish focus again. Do not force-activate a window.
    Start-Sleep -Milliseconds 120
  }
}

function Invoke-PromptLens([ValidateSet('Optimize','Restore','Toggle','Preview')][string]$Mode) {
  if ($script:busy -or $script:paused) { return }
  $script:busy = $true
  try {
    $target = Get-Composer
    if (!$target -or ($Mode -in 'Toggle','Preview' -and $target.Key -cne $script:activeKey)) { return }
    $text = $target.Value.Current.Value
    if ([string]::IsNullOrWhiteSpace($text)) {
      Set-RestoreState $null $null $null
      Show-Notice $labels.empty
      return
    }
    if ($text.Contains([char]0xFFFC)) { Show-Notice $labels.rich 'Warning'; return }
    $undo = $script:previous -and $target.Key -ceq $script:restoreKey -and [string]::Equals($text, $script:lastOptimized, [StringComparison]::Ordinal)
    if ($Mode -eq 'Restore' -and !$undo) {
      Show-Notice $labels.undo
      return
    }
    if ($undo) {
      if ($Mode -in 'Optimize','Preview') { Show-Notice $labels.unchanged; return }
      $next = $script:previous
    } else {
      $result = Get-OptimizedText $text
      if ($result.warning) { Show-Notice $labels.warning 'Warning' }
      $next = $result.text
      if ($result.slots.Count) {
        $dialog = New-FieldDialog $result.slots
        try {
          if (!(Show-LensDialog $dialog)) { return }
          $next = Expand-LensFields $result $dialog.Tag
        } finally {
          $dialog.Dispose()
        }
      }
    }
    if (!$next -or [string]::Equals($text,$next,[StringComparison]::Ordinal)) { Show-Notice $labels.unchanged; return }
    if ($Mode -eq 'Preview') {
      $dialog = New-DraftPreview $next
      try {
        if (!(Show-LensDialog $dialog)) { return }
      } finally { $dialog.Dispose() }
    }
    $current = Get-Composer
    if (!$current -or $target.Key -cne $current.Key -or ![string]::Equals($text, $current.Value.Current.Value, [StringComparison]::Ordinal)) {
      Show-Notice $labels.changed 'Warning'
      return
    }
    $current.Value.SetValue($next)
    # Chromium acknowledges accessibility writes before publishing the new value.
    $expected = $next -replace "\r\n?", "`n"
    $deadline = [DateTime]::UtcNow.AddMilliseconds(900)
    do {
      Start-Sleep -Milliseconds 45
      $actual = $current.Value.Current.Value
      $matched = [string]::Equals(($actual -replace "\r\n?", "`n"), $expected, [StringComparison]::Ordinal)
    } until ($matched -or [DateTime]::UtcNow -ge $deadline)
    if (!$matched) {
      Show-Notice $labels.verify 'Warning'
      return
    }
    if ($undo) { Set-RestoreState $null $null $null }
    else { Set-RestoreState $text $actual $target.Key }
  } catch {
    Show-Notice $labels.error 'Error'
  } finally { $script:busy = $false }
}

function Draw-PromptLensMark($graphics, [bool]$badge) {
  $graphics.SmoothingMode = 'AntiAlias'
  if ($badge) {
    $pen = [Drawing.Pen]::new([Drawing.Color]::WhiteSmoke, 2.2)
    $pen.LineJoin = 'Round'
    $graphics.DrawArc($pen,8,9,16,15, -100, 245)
    $graphics.DrawLines($pen, [Drawing.Point[]]@([Drawing.Point]::new(16,5),[Drawing.Point]::new(11,10),[Drawing.Point]::new(17,14)))
    $pen.Dispose()
    return
  }
  $star = New-Object Drawing.Drawing2D.GraphicsPath
  $star.AddBezier(16,2,18,12,20,14,30,16)
  $star.AddBezier(30,16,20,18,18,20,16,30)
  $star.AddBezier(16,30,14,20,12,18,2,16)
  $star.AddBezier(2,16,12,14,14,12,16,2)
  $brush = [Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(7,7),[Drawing.Point]::new(25,25),
    [Drawing.Color]::FromArgb(66,221,255),[Drawing.Color]::FromArgb(255,133,186))
  $blend = New-Object Drawing.Drawing2D.ColorBlend
  $blend.Colors = @($brush.LinearColors[0],[Drawing.Color]::FromArgb(143,147,255),$brush.LinearColors[1])
  $blend.Positions = [single[]]@(0,0.52,1)
  $brush.InterpolationColors = $blend
  $graphics.FillPath($brush,$star)
  $brush.Dispose()
  $star.Dispose()
}

function New-PromptLensIcon {
  $bitmap = New-Object System.Drawing.Bitmap(32, 32)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  try { $graphics.Clear([System.Drawing.Color]::Transparent); Draw-PromptLensMark $graphics $false } finally { $graphics.Dispose() }
  $handle = $bitmap.GetHicon()
  try { return [Drawing.Icon]::FromHandle($handle).Clone() }
  finally { [void][PromptLensNative]::DestroyIcon($handle); $bitmap.Dispose() }
}

$form = $null
$timer = $null
$hotkeyOptimize = $false
$hotkeyRestore = $false
try {
  if (!$UiTest) {
    # Tray icon: error notifications and a way to quit without Task Manager.
    $script:tray = New-Object System.Windows.Forms.NotifyIcon
    $script:tray.Icon = New-PromptLensIcon
    $script:tray.Text = 'Prompt Lens (Ctrl+Alt+O / Ctrl+Alt+Z)'
    $menu = New-Object System.Windows.Forms.ContextMenuStrip
    $menu.Add_Opening({ param($sender,$evt)
      Set-LensMenu $sender
      $evt.Cancel = $false
    })
    [void]$menu.Items.Add('Prompt Lens')
    $script:tray.ContextMenuStrip = $menu
    $script:tray.Visible = $true

    try { Initialize-Config; Update-Labels | Out-Null } catch { Show-Notice $labels.failure 'Error' }
  }

  $form = New-Object PromptLensOverlay
  $form.FormBorderStyle = 'None'
  $form.ShowInTaskbar = $false
  $form.TopMost = $true
  $form.Text = 'Prompt Lens'
  $form.StartPosition = 'Manual'
  $form.BackColor = [Drawing.Color]::FromArgb(36,36,40)
  $script:button = $form
  $form.Cursor = [Windows.Forms.Cursors]::Hand
  $form.Add_Paint({ param($control,$paintArgs)
    $paintArgs.Graphics.ScaleTransform($control.Width / 32.0, $control.Height / 32.0)
    Draw-PromptLensMark $paintArgs.Graphics ([bool]$script:previous)
  })
  $form.Add_MouseClick({ param($control,$click)
    if ($click.Button -eq 'Left' -and ([Windows.Forms.Control]::ModifierKeys -band [Windows.Forms.Keys]::Shift)) {
      Invoke-PromptLens Preview
    } elseif ($click.Button -eq 'Left') { Invoke-PromptLens Toggle }
    elseif ($click.Button -eq 'Right' -and $menu) { $menu.Show([Windows.Forms.Cursor]::Position) }
  })
  $form.Add_Hotkey({ param($control,$eventArgs)
    if ($eventArgs.Id -eq 1) { Invoke-PromptLens Optimize } else { Invoke-PromptLens Restore }
  })
  Set-RestoreState $null $null $null

  if ($UiTest) {
    # Exercise real form handlers against an isolated draft, without registering hotkeys.
    $box = [Windows.Rect]::new(548,1384,1424,80)
    $bounds = [Windows.Rect]::new(524,1292,1472,260)
    $send = [Windows.Rect]::new(1924,1480,56,56)
    if (!(Test-ComposerGeometry $box $bounds $send)) { throw 'Valid composer rejected' }
    $inline = [Windows.Rect]::new(550,968,1420,80)
    if (Test-ComposerGeometry $inline $bounds $send) { throw 'Inline editor incorrectly matched' }
    if (Test-ComposerGeometry $box $bounds ([Windows.Rect]::new(124,1480,56,56))) { throw 'Another pane incorrectly matched' }
    $script:activeKey = 'test'
    $script:fixture = [pscustomobject]@{ Current = @{ Value = 'draft' } }
    $script:fixture | Add-Member ScriptMethod SetValue { param($value) $this.Current.Value = $value }
    function Get-Composer { return @{ Key = 'test'; Value = $script:fixture } }
    function Show-Notice($message,$level) { if ($level -eq 'Error') { throw $message } }
    $ConfigPath = Join-Path $PSScriptRoot 'missing-test-config.json'
    $form.Bounds = [Drawing.Rectangle]::new(50,50,32,32)
    $image = [Drawing.Bitmap]::new(32,32)
    $form.DrawToBitmap($image,$form.ClientRectangle)
    if ($image.GetPixel(16,16).B -lt 120) { throw 'Icon did not render.' }
    $image.Dispose()
    $click = [Windows.Forms.Control].GetMethod('OnMouseClick', [Reflection.BindingFlags]'Instance,NonPublic')
    $eventData = [Windows.Forms.MouseEventArgs]::new('Left',1,16,16,0)
    $click.Invoke($form,@($eventData))
    if (!$script:previous -or $script:fixture.Current.Value -eq 'draft') { throw 'Click failed.' }
    $click.Invoke($form,@($eventData))
    if ($script:fixture.Current.Value -cne 'draft') { throw 'Restore failed.' }
    Invoke-PromptLens Optimize
    $script:fixture.Current.Value += ' '
    $edited = $script:fixture.Current.Value
    Invoke-PromptLens Restore
    if ($script:fixture.Current.Value -cne $edited) { throw 'Lost a manual edit.' }
    $script:fixture.Current.Value = 'preview me'
    $script:decision = 'Cancel'
    function Show-LensDialog($dialog) {
      $view = $dialog.Controls | Where-Object { $_ -is [Windows.Forms.TextBox] }
      if (!$view.ReadOnly -or !$view.Text.EndsWith('preview me')) { throw 'Preview text mismatch' }
      if ($script:decision -eq 'Edit') { $script:fixture.Current.Value = 'newer draft' }
      return $script:decision -ne 'Cancel'
    }
    Invoke-PromptLens Preview
    if ($script:fixture.Current.Value -cne 'preview me') { throw 'Cancel wrote into draft' }
    $script:decision = 'Edit'
    Invoke-PromptLens Preview
    if ($script:fixture.Current.Value -cne 'newer draft') { throw 'Preview overwrote a new draft' }
    $script:fixture.Current.Value = 'preview me'
    $script:decision = 'Apply'
    Invoke-PromptLens Preview
    if ($script:previous -cne 'preview me' -or $script:fixture.Current.Value -ceq 'preview me') { throw 'Preview was not applied' }
    Invoke-PromptLens Restore
    if ($script:fixture.Current.Value -cne 'preview me') { throw 'Preview restore failed' }
    Write-Host 'Preview cancel, stale draft, apply and restore passed.'
    $fixtureRoot = Join-Path ([IO.Path]::GetTempPath()) ('lens-team-' + [guid]::NewGuid().ToString('N'))
    $script:teamDir = $fixtureRoot
    $ConfigPath = Join-Path $fixtureRoot 'templates.json'
    $testMenu = New-Object Windows.Forms.ContextMenuStrip
    try {
      $script:tray = New-Object Windows.Forms.NotifyIcon
      foreach ($locale in 'zh','en') {
        $script:labels = $strings.$locale
        Set-TrayHint
      }
      Initialize-Config
      $fieldPath = Join-Path $fixtureRoot 'test.json'
      [IO.File]::WriteAllText($fieldPath,'{"format":"prompt-lens/v1","id":"sample","name":"QA","version":"1.0.0","templates":[{"id":"demo","name":"Team","instruction":"For {{field:id}} and {{field:id}}"}]}')
      $fieldInfo = Invoke-TeamAction @('preview',$fieldPath)
      Invoke-TeamAction @('apply',$fieldPath,'--sha256',$fieldInfo.sha256,'--activate','demo') | Out-Null
      $fieldResult = Get-OptimizedText 'draft {{field:id}}'
      $fields = New-FieldDialog $fieldResult.slots
      if ($fields.Tag.Count -ne 1 -or $fields.CancelButton.DialogResult -ne 'Cancel') { throw 'Field dialog mismatch' }
      $fields.Tag['id'].Text = 'QA'
      $expanded = Expand-LensFields $fieldResult $fields.Tag
      if (!$expanded.Contains('For QA and QA') -or !$expanded.EndsWith('draft {{field:id}}')) { throw 'Field expansion failed' }
      $fields.Dispose()
      Invoke-TeamAction @('rollback') | Out-Null
      $packPath = Join-Path $app 'packs/engineering.json'
      $probe = Invoke-TeamAction @('preview',$packPath)
      if (!$probe.sha256 -or $probe.rows.Count -ne 4) { throw 'Preview failed' }
      $review = New-PackReview $probe
      $check = $review.Controls | Where-Object { $_ -is [Windows.Forms.CheckBox] }
      if (!$check -or $check.Tag.Enabled) { throw 'Confirmation must be explicit' }
      $check.Checked = $true
      if (!$check.Tag.Enabled) { throw 'Confirmation not enabled' }
      $review.Dispose()
      Invoke-TeamAction @('apply',$packPath,'--sha256',$probe.sha256,'--revision',$probe.revision) | Out-Null
      Set-LensMenu $testMenu
      $choice = $testMenu.Items[0].DropDownItems | Where-Object { $_.Tag.Key -eq 'team/triage' }
      if (!$choice) { throw 'Missing team template' }
      $choice.PerformClick()
      Set-LensMenu $testMenu
      $english = $testMenu.Items[1].DropDownItems | Where-Object { $_.Tag.Key -eq 'en' }
      $english.PerformClick()
      if ((Get-OptimizedText 'sample').text -notmatch 'reproducible failure') { throw 'Team selection failed' }
      Invoke-TeamAction @('rollback') | Out-Null
      if ((Invoke-TeamAction @('status')).current.id) { throw 'Rollback failed' }
      Write-Host 'Review, menu, language, activation and rollback passed.'
    } finally {
      $testMenu.Dispose()
      foreach ($name in 'templates.json','team-state.json','test.json') {
        $file = Join-Path $fixtureRoot $name
        if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
      }
      if (Test-Path -LiteralPath $fixtureRoot) { [IO.Directory]::Delete($fixtureRoot) }
    }
    Write-Host 'Icon, click, restore and manual edit checks passed.'
    return
  }

  function Set-Shortcuts([bool]$enabled) {
    if ($enabled -eq [bool]$script:keysEnabled) { return }
    $script:keysEnabled = $enabled
    if ($enabled) {
      $script:hotkeyOptimize = [PromptLensNative]::RegisterHotKey($form.Handle, 1, 0x4003, 0x4F)
      $script:hotkeyRestore = [PromptLensNative]::RegisterHotKey($form.Handle, 2, 0x4003, 0x5A)
      if ((!$script:hotkeyOptimize -or !$script:hotkeyRestore) -and !$script:warned) {
        $script:warned = $true
        Show-Notice $labels.hotkey 'Warning'
      }
    } else {
      if ($script:hotkeyOptimize) { [void][PromptLensNative]::UnregisterHotKey($form.Handle, 1) }
      if ($script:hotkeyRestore) { [void][PromptLensNative]::UnregisterHotKey($form.Handle, 2) }
      $script:hotkeyOptimize = $script:hotkeyRestore = $false
    }
  }

  $timer = New-Object Windows.Forms.Timer
  $timer.Interval = 350
  $timer.Add_Tick({
    if ($script:busy) { return }
    try {
      $target = if (!$script:paused) { Get-Composer }
      Set-Shortcuts ([bool]$target)
      if (!$target) {
        $form.Hide()
        $script:activeKey = $null
        if ($script:previous) { Set-RestoreState $null $null $null }
        return
      }
      if ($script:previous -and ($script:restoreKey -cne $target.Key -or ![string]::Equals($target.Value.Current.Value,$script:lastOptimized,[StringComparison]::Ordinal))) {
        Set-RestoreState $null $null $null
      }
      $anchor = Get-Anchor $target
      if (!$anchor) { $form.Hide(); return }
      $script:activeKey = $target.Key
      if ($form.Bounds -ne $anchor) {
        $form.Bounds = $anchor
        $circle = New-Object Drawing.Drawing2D.GraphicsPath
        $circle.AddEllipse(0,0,$anchor.Width,$anchor.Height)
        $form.Region = [Drawing.Region]::new($circle)
        $circle.Dispose()
      }
      if (!$form.Visible) { $form.Show() }
    } catch {
      Set-Shortcuts $false
      $form.Hide()
      $script:activeKey = $null
      if ($script:previous) { Set-RestoreState $null $null $null }
    }
  })
  $timer.Start()

  Write-Log 'Prompt Lens started.'
  [Windows.Forms.Application]::Run()
} catch {
  if (!$UiTest) { Write-Log "Fatal: $($_.Exception.Message)" }
  throw
} finally {
  if ($timer) { $timer.Stop() }
  if ($hotkeyOptimize) { [PromptLensNative]::UnregisterHotKey($form.Handle, 1) | Out-Null }
  if ($hotkeyRestore) { [PromptLensNative]::UnregisterHotKey($form.Handle, 2) | Out-Null }
  if ($script:tray) { $script:tray.Visible = $false; $script:tray.Dispose() }
  if ($form) { $form.Close() }
  if ($ownsMutex) { $mutex.ReleaseMutex() }
  $mutex.Dispose()
  if (!$UiTest) { Write-Log 'Prompt Lens stopped.' }
}
