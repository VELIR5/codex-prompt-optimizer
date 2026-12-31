param([string]$NodeArchive,[string]$NsisArchive)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path $PSScriptRoot
Set-Location -LiteralPath $root
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$work = Join-Path $root ('output/build-' + [guid]::NewGuid().ToString('N'))
$stage = Join-Path $work 'portable'
$dest = Join-Path $root 'output/dist'
New-Item -ItemType Directory -Force -Path $dest,"$stage/runtime","$stage/scripts","$stage/src" | Out-Null
$node = 'node-v24.24.0-win-x64'
if (!$NodeArchive) {
  $NodeArchive = Join-Path $work 'node.zip'
  curl.exe -fsSL --connect-timeout 20 --max-time 240 --retry 2 "https://nodejs.org/dist/v24.24.0/$node.zip" -o $NodeArchive
  if ($LASTEXITCODE) { throw 'Node download failed' }
}
if ((Get-FileHash -LiteralPath $NodeArchive).Hash -ne '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc') {
  throw 'Unexpected Node.js archive checksum'
}
$archive = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $NodeArchive).Path)
try {
  foreach ($name in 'node.exe','LICENSE') {
    [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry("$node/$name"), "$stage/runtime/$name")
  }
} finally { $archive.Dispose() }
Copy-Item LICENSE,README.md,README.zh-CN.md,SECURITY.md,PRIVACY.md,NOTICE,CHANGELOG.md,CONTRIBUTING.md -Destination $stage
Copy-Item scripts/windows-companion.ps1,scripts/optimize-cli.mjs,scripts/team-store.mjs,scripts/team.mjs,scripts/tray.ps1,scripts/strings.json,scripts/deploy-pack.ps1,scripts/acceptance.mjs -Destination "$stage/scripts"
Copy-Item src/config.mjs,src/optimizer.mjs,src/pack.mjs,src/cases.mjs -Destination "$stage/src"
New-Item -ItemType Directory -Path "$stage/packs" | Out-Null
Copy-Item packs/engineering.json,packs/service.json,packs/engineering.cases.json,packs/service.cases.json -Destination "$stage/packs"
New-Item -ItemType Directory -Path "$stage/docs" | Out-Null
Copy-Item docs/DEPLOYMENT.md,docs/TEAMS.md,docs/TEAMS.zh-CN.md,docs/zh-studio.png,docs/en-preview.png -Destination "$stage/docs"
$studio = Join-Path $dest 'Prompt-Lens-Studio.html'
node scripts/build-studio.mjs $studio
if ($LASTEXITCODE) { throw 'Studio build failed. Run npm ci first.' }
Copy-Item -LiteralPath $studio -Destination $stage
$logo = Join-Path $work 'lens.ico'
& "$PSScriptRoot/build-icon.ps1" -Path $logo
$compiler = "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$flags = @('/nologo','/target:winexe','/platform:x64','/optimize+','/r:System.Windows.Forms.dll')
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid release version' }
$metadata = Join-Path $work 'version.cs'
Set-Content -LiteralPath $metadata -Encoding ascii -Value ('[assembly: System.Reflection.AssemblyVersion("' + $version + '.0")]')
& $compiler @flags /codepage:65001 "/win32icon:$logo" "/out:$stage\Prompt Lens.exe" "$PSScriptRoot\Launcher.cs" $metadata
if ($LASTEXITCODE) { throw 'Launcher build failed' }
if ([Diagnostics.FileVersionInfo]::GetVersionInfo("$stage\Prompt Lens.exe").FileVersion -ne "$version.0") { throw 'Launcher version mismatch' }
$portable = Join-Path $dest 'Prompt-Lens-Portable-x64.zip'
$setup = Join-Path $dest 'Prompt-Lens-Setup-x64.exe'
if (!$NsisArchive) {
  $NsisArchive = Join-Path $work 'nsis.zip'
  curl.exe -fsSL --max-time 180 --retry 3 'https://downloads.sourceforge.net/project/nsis/NSIS%203/3.13/nsis-3.13.zip' -o $NsisArchive
  if ($LASTEXITCODE) { throw 'NSIS download failed' }
}
if ((Get-FileHash -LiteralPath $NsisArchive).Hash -ne 'ba63dffc4410ee89193e1cb5a41989991bd77c61068da17e3156d136b7b0b3d8') {
  throw 'Invalid NSIS archive checksum'
}
Expand-Archive -LiteralPath $NsisArchive -DestinationPath $work
Copy-Item -LiteralPath "$work/nsis-3.13/COPYING" -Destination "$stage/NSIS-LICENSE.txt"
Compress-Archive -Path "$stage/*" -DestinationPath $portable -Force
$cleanup = Join-Path $work 'files.nsh'
$manifest = @('!macro CleanPayload folder')
foreach ($file in Get-ChildItem -LiteralPath $stage -File -Recurse) {
  $manifest += '  Delete "${folder}' + $file.FullName.Substring($stage.Length) + '"'
}
$manifest += '  Delete "${folder}\installed.marker"','  Delete "${folder}\Uninstall.exe"'
foreach ($dir in Get-ChildItem -LiteralPath $stage -Directory) {
  $manifest += '  RMDir "${folder}\' + $dir.Name + '"'
}
$manifest += '  RMDir "${folder}"','!macroend'
Set-Content -LiteralPath $cleanup -Value $manifest -Encoding ascii
& "$work/nsis-3.13/Bin/makensis.exe" /V2 /INPUTCHARSET UTF8 "/DVERSION=$version" "/DLOGO=$logo" "/DSTAGE=$stage" "/DDEST=$dest" "/DCLEANUP=$cleanup" "$PSScriptRoot\setup.nsi"
if ($LASTEXITCODE) { throw 'Installer build failed' }
$verify = Join-Path $work 'verify package'
Expand-Archive -LiteralPath $portable -DestinationPath $verify
$portableTest = Start-Process -FilePath "$verify/Prompt Lens.exe" -ArgumentList '--verify' -WindowStyle Hidden -Wait -PassThru
if ($portableTest.ExitCode) { throw 'Portable launcher failed' }
foreach ($file in Get-ChildItem -LiteralPath $stage -File -Recurse) {
  $copy = $verify + $file.FullName.Substring($stage.Length)
  if ((Get-FileHash -LiteralPath $copy).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) { throw "Mismatch: $copy" }
}
foreach ($test in '-SelfTest','-UiTest') {
  powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "$verify/scripts/windows-companion.ps1" $test
  if ($LASTEXITCODE) { throw "Packaged test failed: $test" }
}
$pilot = Join-Path $work 'pilot profile'
$example = Join-Path $verify 'packs/engineering.json'
$approved = (Get-FileHash -LiteralPath $example).Hash
$cases = Join-Path $verify 'packs/engineering.cases.json'
$invalidCases = Join-Path $verify 'packs/service.cases.json'
$rejection = Start-Process -FilePath "$verify/runtime/node.exe" -ArgumentList ('"'+$verify+'/scripts/team.mjs" apply "'+$example+'" --dir "'+$pilot+'" --sha256 '+$approved+' --cases "'+$invalidCases+'"') -Wait -WindowStyle Hidden -PassThru -RedirectStandardError "$work/rejection.log"
if ($rejection.ExitCode -ne 1 -or (Test-Path -LiteralPath $pilot) -or !(Select-String -LiteralPath "$work/rejection.log" -Pattern 'Invalid case at row' -Quiet)) { throw 'Incompatible test cases did not prevent deployment' }
foreach ($action in 'install','unchanged') {
  $receipt = powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$verify/scripts/deploy-pack.ps1" -Pack $example -Sha256 $approved -Settings $pilot -Template triage -Cases $cases | ConvertFrom-Json
  if ($LASTEXITCODE -or $receipt.change -ne $action -or $receipt.active -ne 'team/triage') { throw 'Pack deployment check failed' }
}
& "$verify/runtime/node.exe" "$verify/scripts/team.mjs" rollback --dir $pilot | Out-Null
if ($LASTEXITCODE) { throw 'Pack rollback check failed' }
Get-FileHash -LiteralPath $setup,$portable,$studio | ForEach-Object {
  $_.Hash.ToLowerInvariant() + '  ' + [IO.Path]::GetFileName($_.Path)
} | Set-Content -Encoding ascii -LiteralPath "$dest/SHA256SUMS.txt"
Write-Host "Verified Prompt Lens $version in $dest"
