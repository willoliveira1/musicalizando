# Remove o Agrega Músicas instalado por scripts\instalar.ps1.
# Os seus dados (banco, backups locais e logs) NÃO são apagados: eles ficam em
# %APPDATA%\agrega-musicas e devem ser removidos à mão, se você quiser.
#
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\desinstalar.ps1

$ErrorActionPreference = "Stop"

if (Get-Process -Name "agrega-musicas" -ErrorAction SilentlyContinue) {
    throw "O Agrega Músicas está aberto. Feche o aplicativo e rode o script de novo."
}

$destinoDir = Join-Path $env:LOCALAPPDATA "Programs\AgregaMusicas"
$atalhos = @(
    (Join-Path ([Environment]::GetFolderPath("Desktop")) "Agrega Músicas.lnk"),
    (Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs\Agrega Músicas.lnk")
)

foreach ($caminho in $atalhos) {
    if (Test-Path $caminho) { Remove-Item $caminho -Force }
}
if (Test-Path $destinoDir) { Remove-Item $destinoDir -Recurse -Force }

Write-Host "Agrega Músicas removido."
Write-Host "Seus dados continuam em $env:APPDATA\agrega-musicas."
