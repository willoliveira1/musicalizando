# Remove o Musicalizando instalado por scripts\instalar.ps1.
# Os seus dados (banco, backups locais e logs) NÃO são apagados: eles ficam em
# %APPDATA%\musicalizando e devem ser removidos à mão, se você quiser.
#
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\desinstalar.ps1

$ErrorActionPreference = "Stop"

if (Get-Process -Name "musicalizando" -ErrorAction SilentlyContinue) {
    throw "O Musicalizando está aberto. Feche o aplicativo e rode o script de novo."
}

$destinoDir = Join-Path $env:LOCALAPPDATA "Programs\Musicalizando"
$atalhos = @(
    (Join-Path ([Environment]::GetFolderPath("Desktop")) "Musicalizando.lnk"),
    (Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs\Musicalizando.lnk"),
    # Nome anterior do app (Etapa 30).
    (Join-Path ([Environment]::GetFolderPath("Desktop")) "Agrega Músicas.lnk"),
    (Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs\Agrega Músicas.lnk")
)

foreach ($caminho in $atalhos) {
    if (Test-Path $caminho) { Remove-Item $caminho -Force }
}
if (Test-Path $destinoDir) { Remove-Item $destinoDir -Recurse -Force }

$antigoDir = Join-Path $env:LOCALAPPDATA "Programs\AgregaMusicas"
if (Test-Path $antigoDir) { Remove-Item $antigoDir -Recurse -Force }

Write-Host "Musicalizando removido."
Write-Host "Seus dados continuam em $env:APPDATA\musicalizando."
