# Only on a new GitHub-hosted Windows runner. Never touch an existing installation.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
  throw 'Installer smoke test requires a disposable GitHub-hosted Windows VM.'
}
$setup = (Resolve-Path -LiteralPath 'output/dist/Prompt-Lens-Setup-x64.exe').Path
$root = Join-Path $env:LOCALAPPDATA 'Programs\PromptLens\app'
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\VELIR5.PromptLens'
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Prompt Lens.lnk'
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Prompt Lens.lnk'
$settings = Join-Path $env:APPDATA 'PromptLens'
$targets = @((Split-Path -Parent $root),$settings,$desktop,$menu,$key)
foreach ($path in $targets) {
  if (Test-Path -LiteralPath $path) { throw 'Requires a clean runner profile.' }
}
function Assert-NoAutostart {
  if ((Test-Path -LiteralPath $runKey) -and ((Get-Item -LiteralPath $runKey).GetValueNames() -contains 'PromptLens')) {
    throw 'Unexpected startup registration'
  }
}
function Run-Checked([string]$File,[string]$Options) {
  $proc = Start-Process -FilePath $File -ArgumentList $Options -WindowStyle Hidden -PassThru -Wait
  if ($proc.ExitCode) { throw "Installer test failed with exit $($proc.ExitCode)" }
}
Assert-NoAutostart
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
foreach ($pass in 1,2) {
  Run-Checked $setup '/S'
  if ((Get-ItemPropertyValue $key DisplayVersion) -ne $version) { throw 'Version registration mismatch' }
  foreach ($file in @($desktop,$menu,"$root\Uninstall.exe","$root\installed.marker","$root\Prompt-Lens-Studio.html")) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing file $file" }
  }
  $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($desktop)
  if ($shortcut.TargetPath -ne "$root\Prompt Lens.exe") { throw 'Shortcut target mismatch' }
  Assert-NoAutostart
  Run-Checked "$root\Prompt Lens.exe" '--verify'
  if ($pass -eq 1) {
    New-Item -ItemType Directory -Path $settings | Out-Null
    [IO.File]::WriteAllText("$settings\templates.json",'{"language":"en"}')
  }
  if ([IO.File]::ReadAllText("$settings\templates.json") -cne '{"language":"en"}') { throw 'User settings changed' }
  Write-Host "Setup pass $pass OK"
}
Run-Checked "$root\Uninstall.exe" '/S'
foreach ($path in $root,$desktop,$menu,$key) {
  if (Test-Path -LiteralPath $path) { throw "Unexpected remnant $path" }
}
Assert-NoAutostart
if ([IO.File]::ReadAllText("$settings\templates.json") -cne '{"language":"en"}') { throw 'User settings lost' }
Write-Host 'Installer registration, reinstall, app management and settings retention verified.'
