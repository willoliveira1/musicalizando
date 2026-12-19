# Publica a versão atual do Musicalizando como release no GitHub (Etapa 31).
#
# Compila, gera o manifesto e o patch a partir do .exe publicado na release
# anterior, e cria a release vX.Y.Z com as novidades do CHANGELOG.md. O app
# instalado acha a release sozinho e se atualiza baixando só o patch.
#
# Uso, na raiz do projeto, depois do commit e do git push:
#   powershell -ExecutionPolicy Bypass -File scripts\publicar.ps1
#
# Opções:
#   -Fallback   compila com o go build em vez do wails3 (quando o Smart App
#               Control barrar o .exe gerado pelo wails3); não gera instalador.
#   -FullOnly   exceção: a versão não sai por patch e o app baixa o .exe
#               inteiro (por exemplo, quando muda algo que o patch não leva).

param(
    [switch]$Fallback,
    [switch]$FullOnly
)

$ErrorActionPreference = "Stop"
$raiz = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $raiz

function Invoke-Checked {
    param([string]$Descricao, [scriptblock]$Comando)
    & $Comando
    if ($LASTEXITCODE -ne 0) { throw "$Descricao falhou (código $LASTEXITCODE)." }
}

# No Windows PowerShell 5.1, o 2>$null num comando nativo vira erro fatal com
# o "Stop" ligado; aqui o erro é resposta esperada (release que não existe).
function Invoke-Quiet {
    param([scriptblock]$Comando)
    $antes = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try { & $Comando 2>$null } finally { $ErrorActionPreference = $antes }
}

# --- Conferências ------------------------------------------------------------

$versaoGo = Join-Path $raiz "internal\version\version.go"
$versao = (Select-String -Path $versaoGo -Pattern 'Version = "(.+)"').Matches[0].Groups[1].Value
$tag = "v$versao"
Write-Host "Publicando o Musicalizando $versao" -ForegroundColor Cyan

if (git status --porcelain) {
    throw "Há mudanças não commitadas. Faça o commit antes de publicar."
}
$ramo = git rev-parse --abbrev-ref HEAD
if ($ramo -ne "master") {
    throw "A publicação sai do master (ramo atual: $ramo)."
}
Invoke-Checked "git fetch" { git fetch --quiet origin }
$head = git rev-parse HEAD
$remoto = git rev-parse origin/master
if ($head -ne $remoto) {
    throw "O master local não está igual ao do GitHub. Rode 'git push' antes de publicar."
}

$null = Invoke-Quiet { gh release view $tag }
if ($LASTEXITCODE -eq 0) {
    throw "A release $tag já existe. Suba a versão antes de publicar de novo."
}

# Notas: a seção da versão no CHANGELOG.md, com o cabeçalho (o app lê o mesmo formato).
$changelog = Get-Content (Join-Path $raiz "internal\changelog\CHANGELOG.md") -Encoding UTF8
$inicio = -1
for ($i = 0; $i -lt $changelog.Count; $i++) {
    if ($changelog[$i] -match "^##\s+$([regex]::Escape($versao))\s") { $inicio = $i; break }
}
if ($inicio -lt 0) {
    throw "O CHANGELOG.md não tem a seção da versão $versao."
}
$fim = $changelog.Count
for ($i = $inicio + 1; $i -lt $changelog.Count; $i++) {
    if ($changelog[$i] -match "^##\s") { $fim = $i; break }
}
$notas = ($changelog[$inicio..($fim - 1)] -join "`n").Trim()

# --- Compilação --------------------------------------------------------------

$instalador = Join-Path $raiz "bin\musicalizando-amd64-installer.exe"
if (Test-Path $instalador) { Remove-Item $instalador -Force }

if ($Fallback) {
    Write-Host "Compilando com go build (sem instalador)..." -ForegroundColor Cyan
    Push-Location (Join-Path $raiz "frontend")
    try { Invoke-Checked "npm run build" { npm run build } } finally { Pop-Location }
    Invoke-Checked "go build" { go build -tags production -trimpath -buildvcs=false -ldflags="-w -s -H windowsgui" -o bin/musicalizando.exe . }
} elseif (Get-Command makensis -ErrorAction SilentlyContinue) {
    # Uma compilação só: o instalador leva o mesmo .exe que vai na release.
    Write-Host "Compilando e gerando o instalador (wails3 package)..." -ForegroundColor Cyan
    Invoke-Checked "wails3 package" { wails3 package }
} else {
    Write-Host "Compilando (wails3 build; sem makensis, sem instalador)..." -ForegroundColor Cyan
    Invoke-Checked "wails3 build" { wails3 build }
}

$exe = Join-Path $raiz "bin\musicalizando.exe"
$saidaVersao = (& $exe --self-test | Out-String).Trim()
if ($saidaVersao -ne "musicalizando $versao") {
    throw "O .exe compilado respondeu '$saidaVersao', esperava 'musicalizando $versao'."
}

# --- Manifesto e patch -------------------------------------------------------

$dist = Join-Path $env:TEMP "musicalizando-release-$versao"
if (Test-Path $dist) { Remove-Item $dist -Recurse -Force }
New-Item -ItemType Directory -Force $dist | Out-Null
Copy-Item $exe (Join-Path $dist "musicalizando.exe")

$argsPatch = @("-new", (Join-Path $dist "musicalizando.exe"), "-version", $versao, "-out", $dist)
if ($FullOnly) {
    $argsPatch += "-full-only"
    Write-Host "Versão marcada como exceção: o app vai baixar o .exe inteiro." -ForegroundColor Yellow
} else {
    $anterior = Invoke-Quiet { gh release list --exclude-drafts --exclude-pre-releases --limit 1 --json tagName -q ".[0].tagName" }
    if ($anterior) {
        $pastaAnterior = Join-Path $dist "anterior"
        Invoke-Checked "gh release download $anterior" { gh release download $anterior -p musicalizando.exe -D $pastaAnterior }
        $argsPatch += @("-old", (Join-Path $pastaAnterior "musicalizando.exe"), "-old-version", $anterior.TrimStart("v"))
        Write-Host "Patch a partir da $anterior." -ForegroundColor Cyan
    } else {
        Write-Host "Sem release anterior: esta sai sem patch." -ForegroundColor Yellow
    }
}

# Compilado para um arquivo fixo: o 'go run' gera um .exe novo a cada vez, e o
# Smart App Control às vezes barra.
$makepatch = Join-Path $dist "makepatch.exe"
Invoke-Checked "go build ./cmd/makepatch" { go build -o $makepatch ./cmd/makepatch }
Invoke-Checked "makepatch" { & $makepatch @argsPatch }

$anexos = @(
    (Join-Path $dist "musicalizando.exe"),
    (Join-Path $dist "update-$versao.json")
)
$anexos += Get-ChildItem $dist -Filter "*.patch" | ForEach-Object { $_.FullName }
if (Test-Path $instalador) { $anexos += $instalador }

# --- Release -----------------------------------------------------------------

$arquivoNotas = Join-Path $dist "notas.md"
[System.IO.File]::WriteAllText($arquivoNotas, $notas, (New-Object System.Text.UTF8Encoding $false))

Write-Host "Criando a release $tag..." -ForegroundColor Cyan
Invoke-Checked "gh release create" { gh release create $tag --title "Musicalizando $versao" --notes-file $arquivoNotas --target $head @anexos }

Write-Host ""
Write-Host "Publicada: $(gh release view $tag --json url -q .url)" -ForegroundColor Green
foreach ($a in $anexos) {
    $kb = [math]::Round((Get-Item $a).Length / 1KB)
    Write-Host ("  {0} ({1} KB)" -f (Split-Path $a -Leaf), $kb) -ForegroundColor DarkGray
}
Write-Host ""
Write-Host "Para instalar neste PC o mesmo .exe que foi publicado:" -ForegroundColor Cyan
Write-Host "  powershell -ExecutionPolicy Bypass -File scripts\instalar.ps1" -ForegroundColor DarkGray
