# Instala o Musicalizando para o usuário atual, sem administrador e sem
# instalador (o Smart App Control do Windows bloqueia instaladores sem
# assinatura). Copia o .exe e cria os atalhos.
#
# Uso, na raiz do projeto:  powershell -ExecutionPolicy Bypass -File scripts\instalar.ps1

$ErrorActionPreference = "Stop"

$origem = Join-Path $PSScriptRoot "..\bin\musicalizando.exe" | Resolve-Path -ErrorAction SilentlyContinue
if (-not $origem) {
    throw "bin\musicalizando.exe não encontrado. Rode 'wails3 build' antes."
}

$destinoDir = Join-Path $env:LOCALAPPDATA "Programs\Musicalizando"
$destino = Join-Path $destinoDir "musicalizando.exe"

if (Get-Process -Name "musicalizando" -ErrorAction SilentlyContinue) {
    throw "O Musicalizando está aberto. Feche o aplicativo e rode o script de novo."
}

# O .exe precisa ser mais novo que a versão: já aconteceu de compilar antes de
# subir a versão e instalar um binário com o número anterior.
$versaoGo = Join-Path $PSScriptRoot "..\internal\version\version.go" | Resolve-Path
$versao = (Select-String -Path $versaoGo -Pattern 'Version = "(.+)"').Matches[0].Groups[1].Value
if ((Get-Item $origem).LastWriteTime -lt (Get-Item $versaoGo).LastWriteTime) {
    throw "bin\musicalizando.exe é mais antigo que version.go (versão $versao). Rode 'wails3 build' de novo antes de instalar."
}

New-Item -ItemType Directory -Force $destinoDir | Out-Null
Copy-Item $origem $destino -Force

# Instalação anterior, de quando o app se chamava Agrega Músicas (Etapa 30):
# sem isso, sobram um programa e dois atalhos apontando para um .exe que não
# existe mais. Os dados em %APPDATA% não são tocados aqui.
$antigoDir = Join-Path $env:LOCALAPPDATA "Programs\AgregaMusicas"
$antigosAtalhos = @(
    (Join-Path ([Environment]::GetFolderPath("Desktop")) "Agrega Músicas.lnk"),
    (Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs\Agrega Músicas.lnk")
)
foreach ($antigo in $antigosAtalhos) {
    if (Test-Path $antigo) {
        Remove-Item $antigo -Force
        Write-Host "Atalho antigo removido: $antigo"
    }
}
if (Test-Path $antigoDir) {
    Remove-Item $antigoDir -Recurse -Force
    Write-Host "Instalação antiga removida: $antigoDir"
}

$atalhos = @(
    (Join-Path ([Environment]::GetFolderPath("Desktop")) "Musicalizando.lnk"),
    (Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs\Musicalizando.lnk")
)

$shell = New-Object -ComObject WScript.Shell
foreach ($caminho in $atalhos) {
    New-Item -ItemType Directory -Force (Split-Path $caminho) | Out-Null
    $atalho = $shell.CreateShortcut($caminho)
    $atalho.TargetPath = $destino
    $atalho.WorkingDirectory = $destinoDir
    $atalho.IconLocation = $destino
    $atalho.Description = "Repertório, acordes e tablaturas para estudo de guitarra"
    $atalho.Save()
}

Write-Host "Musicalizando $versao instalado em $destinoDir"
Write-Host "Atalhos criados na Área de Trabalho e no Menu Iniciar."
Write-Host "Seus dados continuam em $env:APPDATA\musicalizando (o script não mexe neles)."
