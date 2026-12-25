param([string]$NodeArchive)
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
  curl.exe -fsSL --retry 3 "https://nodejs.org/dist/v24.24.0/$node.zip" -o $NodeArchive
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
Copy-Item LICENSE,README.md,README.zh-CN.md -Destination $stage
Copy-Item scripts/windows-companion.ps1,scripts/optimize-cli.mjs -Destination "$stage/scripts"
Copy-Item src/config.mjs,src/optimizer.mjs -Destination "$stage/src"
$compiler = "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$flags = @('/nologo','/target:winexe','/platform:x64','/optimize+','/r:System.Windows.Forms.dll')
& $compiler @flags "/out:$stage\Prompt Lens.exe" "$PSScriptRoot\Launcher.cs"
if ($LASTEXITCODE) { throw 'Launcher build failed' }
$portable = "$dest/Prompt-Lens-Portable-x64.zip"
$setup = "$dest/Prompt-Lens-Setup-x64.exe"
Compress-Archive -Path "$stage/*" -DestinationPath $portable -Force
& $compiler @flags /define:SETUP /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll "/resource:$portable,payload.zip" "/out:$setup" "$PSScriptRoot\Launcher.cs"
if ($LASTEXITCODE) { throw 'Installer build failed' }
$verify = Join-Path $work 'verify package'
$check = Start-Process -FilePath $setup -ArgumentList ('--verify "' + $verify + '"') -WindowStyle Hidden -PassThru -Wait
if ($check.ExitCode) { throw 'Installer extraction failed' }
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
Get-FileHash -LiteralPath $setup,$portable | ForEach-Object {
  $_.Hash.ToLowerInvariant() + '  ' + [IO.Path]::GetFileName($_.Path)
} | Set-Content -Encoding ascii -LiteralPath "$dest/SHA256SUMS.txt"
Write-Host "Verified Prompt Lens $version in $dest"
