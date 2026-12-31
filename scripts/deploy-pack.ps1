# Run in the target user's session. The caller supplies a digest from a trusted channel.
[CmdletBinding(SupportsShouldProcess)]
param(
  [Parameter(Mandatory)][string]$Pack,
  [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$Sha256,
  [string]$Settings = (Join-Path $env:APPDATA 'PromptLens'),
  [switch]$Replace,
  [switch]$ReviewOnly,
  [string]$Template,
  [string]$Cases
)
$ErrorActionPreference = 'Stop'
$node = Join-Path (Split-Path -Parent $PSScriptRoot) 'runtime/node.exe'
if (!(Test-Path -LiteralPath $node)) { $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source }
$script:originalEncoding = [Console]::OutputEncoding
$cli = Join-Path $PSScriptRoot 'team.mjs'
$file = (Resolve-Path -LiteralPath $Pack).Path
function Invoke-PackCommand([string[]]$Options) {
  try {
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    $output = & $node $cli @Options --dir $Settings
  } finally { [Console]::OutputEncoding = $script:originalEncoding }
  if ($LASTEXITCODE) { throw "Pack command failed ($($Options[0])). No further deployment actions were attempted." }
  return ($output | ConvertFrom-Json)
}
$review = @('preview',$file,'--sha256',$Sha256)
if ($Cases) { $review += @('--cases',(Resolve-Path -LiteralPath $Cases).Path) }
$preview = Invoke-PackCommand $review
if ($ReviewOnly) { $preview | ConvertTo-Json -Depth 10; return }
if ($Template -and !($preview.rows | Where-Object { $_.after.id -ceq $Template })) { throw 'Unknown template ID.' }
if ($preview.change -eq 'replace' -and !$Replace) { throw 'Different pack ID. Review the pack and use -Replace to confirm.' }
if (!$PSCmdlet.ShouldProcess($Settings, "Apply $($preview.id) $($preview.version)")) { return }
$apply = @('apply',$file,'--sha256',$Sha256,'--revision',$preview.revision)
if ($Replace) { $apply += '--replace' }
if ($Template) { $apply += @('--activate',$Template) }
$result = Invoke-PackCommand $apply
$result | Select-Object change,@{n='pack';e={$_.current.id}},@{n='version';e={$_.current.version}},@{n='active';e={$_.current.selected}},@{n='sha256';e={$_.current.sha256}} | ConvertTo-Json
