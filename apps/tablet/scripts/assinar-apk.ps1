<#
.SYNOPSIS
  Assina o APK de release do Fonema com a chave que assinou a versão instalada (CN=Fonema).

.DESCRIPTION
  O Gradle gera o APK de release assinado com a chave de depuração. Para que ele atualize
  a versão instalada, o Android exige a MESMA chave da versão anterior e um versionCode maior.
  Este script alinha o APK, assina com a chave escolhida e confere a impressão SHA-256 do
  certificado antes de aceitar o resultado. A senha é lida do arquivo protegido do Windows
  (Export-Clixml, DPAPI) do usuário atual ou digitada; ela nunca é gravada em disco aqui.

.EXAMPLE
  .\assinar-apk.ps1 -Apk C:\fn3601\apps\tablet\android\app\build\outputs\apk\release\app-release.apk
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory)] [string] $Apk,
  [string] $Saida = (Join-Path (Split-Path $Apk) 'fonema-0.6.0.apk'),
  [string] $PastaChaves = (Join-Path $HOME '.android\fonema'),
  # Impressão do certificado da versão 0.5.1 publicada.
  [string] $ImpressaoEsperada = 'f343fbcd56a2b796f0386aa95d8206c7d0cec1665734e07d1e263d7c7f5aa71e'
)

$ErrorActionPreference = 'Stop'

$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$buildTools = Get-ChildItem (Join-Path $sdk 'build-tools') -Directory |
  Sort-Object { [version]($_.Name -replace '[^0-9.]', '') } -Descending | Select-Object -First 1
if (-not $buildTools) { throw 'Android SDK build-tools não encontrado.' }
$zipalign = Join-Path $buildTools.FullName 'zipalign.exe'
$apksigner = Join-Path $buildTools.FullName 'apksigner.bat'

function Get-Impressao([string] $arquivo) {
  $saida = & $apksigner verify --print-certs $arquivo 2>$null
  $linha = $saida | Select-String 'SHA-256 digest:' | Select-Object -First 1
  if (-not $linha) { return $null }
  return ($linha.Line -split ':\s*')[-1].Trim().ToLowerInvariant()
}

function Get-Senha([System.IO.FileInfo] $chave) {
  $protegidas = Get-ChildItem $PastaChaves -Filter 'senha-*.clixml' -ErrorAction SilentlyContinue
  $propria = $protegidas | Where-Object { $_.BaseName -like "*$($chave.BaseName)*" } | Select-Object -First 1
  if ($propria) {
    $segura = Import-Clixml $propria.FullName
    if ($segura -is [System.Management.Automation.PSCredential]) { $segura = $segura.Password }
    if ($segura -is [securestring]) { return $segura }
  }
  return Read-Host "Senha de $($chave.Name)" -AsSecureString
}

$alinhado = [System.IO.Path]::ChangeExtension($Saida, '.alinhado.apk')
& $zipalign -f -p 4 $Apk $alinhado
if ($LASTEXITCODE) { throw 'zipalign falhou.' }

$chaves = Get-ChildItem $PastaChaves -Filter '*.p12'
if (-not $chaves) { throw "Nenhuma chave .p12 em $PastaChaves." }

foreach ($chave in $chaves) {
  Write-Host "Tentando $($chave.Name)…"
  $segura = Get-Senha $chave
  $ponteiro = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura)
  try {
    $env:FONEMA_KS_PASS = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ponteiro)
    & $apksigner sign --ks $chave.FullName --ks-type PKCS12 --ks-pass env:FONEMA_KS_PASS `
      --out $Saida $alinhado 2>$null
    $ok = -not $LASTEXITCODE
  } finally {
    Remove-Item Env:FONEMA_KS_PASS -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ponteiro)
  }
  if (-not $ok) { Write-Host '  Não foi possível assinar com esta chave.'; continue }
  $impressao = Get-Impressao $Saida
  if ($impressao -eq $ImpressaoEsperada) {
    Remove-Item $alinhado -ErrorAction SilentlyContinue
    Remove-Item "$Saida.idsig" -ErrorAction SilentlyContinue
    Write-Host "APK assinado com a chave da versão instalada: $Saida"
    Write-Host "Instale por cima da 0.5.1 com: adb install -r `"$Saida`""
    exit 0
  }
  Write-Host "  A chave $($chave.Name) não é a da versão instalada (SHA-256 $impressao)."
  Remove-Item $Saida -ErrorAction SilentlyContinue
}

Remove-Item $alinhado -ErrorAction SilentlyContinue
throw 'Nenhuma chave conferiu com a impressão da versão instalada. O APK não foi gerado.'
