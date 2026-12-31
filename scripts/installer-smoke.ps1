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
$prior = Join-Path $env:RUNNER_TEMP 'Prompt-Lens-0.4.0-Setup-x64.exe'
curl.exe -fsSL --max-time 120 --retry 2 'https://github.com/VELIR5/codex-prompt-optimizer/releases/download/v0.4.0/Prompt-Lens-Setup-x64.exe' -o $prior
if ($LASTEXITCODE -or (Get-FileHash -LiteralPath $prior).Hash -ne 'fd2134bdf4fccdef8241fe89e7eb4ad01ea6ab7abb032d9a9dd0ba43ac83fc98') {
  throw 'Cannot verify the published upgrade baseline'
}
# Exercise the fresh installation separately from the real upgrade.
Run-Checked $setup '/S'
Assert-NoAutostart
if ((Get-ItemPropertyValue $key DisplayVersion) -ne $version) { throw 'Fresh install failed' }
Run-Checked "$root\Uninstall.exe" '/S'
foreach ($path in $targets) {
  if (Test-Path -LiteralPath $path) { throw "Fresh install cleanup left $path" }
}
Write-Host 'Fresh setup and removal passed'
foreach ($pass in 1,2,3) {
  $expectedVersion = if ($pass -eq 1) { '0.4.0' } else { $version }
  if ($pass -eq 1) { Run-Checked $prior '/S' } else { Run-Checked $setup '/S' }
  if ((Get-ItemPropertyValue $key DisplayVersion) -ne $expectedVersion) { throw 'Version registration mismatch' }
  foreach ($file in @($menu,"$root\Uninstall.exe","$root\installed.marker","$root\Prompt-Lens-Studio.html")) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing file $file" }
  }
  $shell = New-Object -ComObject WScript.Shell
  if ($shell.CreateShortcut($menu).TargetPath -ne "$root\Prompt Lens.exe") { throw 'Start Menu target mismatch' }
  if ($pass -eq 1) {
    Assert-NoAutostart
    if ($shell.CreateShortcut($desktop).TargetPath -ne "$root\Prompt Lens.exe") { throw 'Desktop target mismatch' }
    Run-Checked "$root\Prompt Lens.exe" '--verify'
    New-Item -ItemType Directory -Path $settings | Out-Null
    [IO.File]::WriteAllText("$settings\templates.json",'{"language":"en"}')
    $pack = "$root\packs\engineering.json"
    $digest = (Get-FileHash -LiteralPath $pack).Hash
    & "$root\runtime\node.exe" "$root\scripts\team.mjs" apply $pack --dir $settings --sha256 $digest --activate triage | Out-Null
    if ($LASTEXITCODE) { throw 'Could not prepare the previous profile' }
    $stateHash = (Get-FileHash -LiteralPath "$settings\team-state.json").Hash
    Remove-Item -LiteralPath $desktop
    if (!(Test-Path $runKey)) { New-Item -Path $runKey | Out-Null }
    $expected = '"' + $root + '\Prompt Lens.exe"'
    New-ItemProperty -Path $runKey -Name PromptLens -Value $expected -PropertyType String | Out-Null
  } elseif ($pass -eq 2) {
    $status = & "$root\runtime\node.exe" "$root\scripts\team.mjs" status --dir $settings | ConvertFrom-Json
    if ($LASTEXITCODE -or $status.active -ne 'team/triage' -or $status.language -ne 'en') { throw 'Upgrade lost the active team template' }
    Write-Host "Verified upgrade from 0.4.0 to $version with team settings"
    if (Test-Path -LiteralPath $desktop) { throw 'Deleted shortcut reappeared' }
    if ((Get-ItemPropertyValue $runKey PromptLens) -ne $expected) { throw 'Sign-in preference lost' }
    $other = $shell.CreateShortcut($desktop)
    $other.TargetPath = "$env:SystemRoot\System32\notepad.exe"
    $other.Save()
    Set-ItemProperty -LiteralPath $key -Name DisplayVersion -Value '99.0.0'
    $older = Start-Process -FilePath $setup -ArgumentList '/S' -WindowStyle Hidden -PassThru -Wait
    if ($older.ExitCode -ne 13 -or (Get-ItemPropertyValue $key DisplayVersion) -ne '99.0.0') { throw 'Downgrade was not blocked' }
    Set-ItemProperty -LiteralPath $key -Name DisplayVersion -Value $version
    Write-Host 'Downgrade blocked without modifying existing install'
  } else {
    if ($shell.CreateShortcut($desktop).TargetPath -ne $other.TargetPath) { throw 'Another shortcut was overwritten' }
    if (Test-Path "$root.previous") { throw 'Prior app tree was not retired' }
    Run-Checked "$root\Prompt Lens.exe" '--verify'
  }
  if ([IO.File]::ReadAllText("$settings\templates.json") -cne '{"language":"en"}') { throw 'User settings changed' }
  if ((Get-FileHash -LiteralPath "$settings\team-state.json").Hash -ne $stateHash) { throw 'Team snapshot changed' }
  Write-Host "Setup pass $pass OK"
}
Run-Checked "$root\Uninstall.exe" '/S'
foreach ($path in $root,$menu,$key) {
  if (Test-Path -LiteralPath $path) { throw "Unexpected remnant $path" }
}
Assert-NoAutostart
if ($shell.CreateShortcut($desktop).TargetPath -ne $other.TargetPath) { throw 'Another shortcut was removed' }
if ([IO.File]::ReadAllText("$settings\templates.json") -cne '{"language":"en"}') { throw 'User settings lost' }
Write-Host 'Installer registration, reinstall, app management and settings retention verified.'
