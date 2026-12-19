# Musicalizando

Aplicativo para Windows de estudo de guitarra: reúne num lugar só o repertório que você está aprendendo, um dicionário de acordes e um editor de tablaturas. Funciona inteiro no seu computador, sem conta, sem login e sem servidor.

## O que ele faz

**Repertório**
- Lista das músicas que você está estudando, com artista, estilo e status (Sem status, Quero aprender, Aprendendo, Aprendida), com filtros e ordenação por coluna.
- Cada música guarda os links dela (Cifra Club, Ultimate Guitar, Songsterr, YouTube e outros). Ao colar um link, o nome da música e o do artista são preenchidos sozinhos.
- Os links abrem em **abas dentro do próprio app**, inclusive os sites que não deixam ser embutidos, com tema escuro e zoom guardado por site.
- Músicas repetidas por diferença de acento ou pontuação ("Admiravel" e "Admirável") viram uma só.

**Acordes**
- Dicionário de acordes de guitarra e de ukulele, com diagrama, notas e som de cada forma.
- Dá para editar, esconder e favoritar formas, e voltar à original quando quiser.

**Tablaturas**
- Editor de tablaturas para guitarra, baixo e ukulele, com afinações e reprodução do som (funciona sem internet).

**Outros**
- Menu lateral personalizável: reordene as telas e esconda as que você não usa.
- Backup e restauração dos seus dados em Configurações.
- Novidades de cada versão em Configurações → Sobre.

## Instalação

Requisitos: Windows 10 ou 11, 64 bits. O WebView2 (o motor do Edge que desenha a janela) já vem no Windows 11; no Windows 10, o instalador instala se faltar.

### Pelo instalador

1. Baixe o `musicalizando-amd64-installer.exe` da página de [Releases](https://github.com/willoliveira1/musicalizando/releases), ou gere o seu (veja [Gerar o instalador](#gerar-o-instalador)).
2. Dê dois cliques nele e siga as telas. Não precisa de administrador: o app vai para `%LOCALAPPDATA%\Programs\Musicalizando` e ganha atalhos na Área de Trabalho e no Menu Iniciar.
3. Na última tela, deixe marcado "Executar Musicalizando".

O instalador não é assinado digitalmente, então o Windows pode avisar antes de abrir:
- **"O Windows protegeu o computador" (SmartScreen):** clique em **Mais informações → Executar assim mesmo**.
- **Smart App Control** ligado pode bloquear o instalador sem dar opção. Nesse caso, use a [instalação por script](#pelo-script-sem-instalador).

### Pelo script (sem instalador)

Baixa o `musicalizando.exe` da última release, confere o hash e instala na mesma pasta que o instalador usa, com os mesmos atalhos. Não precisa compilar nada, e o Smart App Control não barra como barra o instalador. Na pasta do projeto:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\instalar.ps1 -Release
```

Quem compila o app na própria máquina (veja [Desenvolvimento](#desenvolvimento)) instala o que acabou de compilar, sem o `-Release`:

```powershell
wails3 build
powershell -ExecutionPolicy Bypass -File scripts\instalar.ps1
```

Para remover, use `scripts\desinstalar.ps1`.

## Atualizar

O próprio app avisa quando sai uma versão nova: aparece um selo "nova versão" ao lado da versão, na barra lateral. Em **Configurações → Sobre** ficam as novidades e o botão **Atualizar e reiniciar**; também dá para procurar na hora com **Verificar atualizações**.

A atualização baixa só o que mudou: um patch de algumas centenas de KB em vez dos ~9 MB do app inteiro. Antes de trocar, o app confere que a versão nova abre; se o Windows bloquear, nada muda. Quando o patch não serve (uma versão foi pulada sem patch, ou a versão foi publicada como exceção), o app baixa o `.exe` inteiro sozinho.

Se o app não abrir, `scripts\instalar.ps1 -Release` instala a última versão por cima. Em qualquer caso, seus dados continuam onde estão.

### Desinstalar

Pelo Windows, em **Configurações → Aplicativos → Aplicativos instalados → Musicalizando → Desinstalar**, ou pelo `uninstall.exe` na pasta do app.

### Onde ficam os seus dados

Repertório, tablaturas, acordes personalizados e configurações ficam em `%APPDATA%\musicalizando`. **Nem a desinstalação nem a atualização apagam essa pasta.** Antes de formatar o PC, guarde essa pasta (ou um backup feito em Configurações → Backup) e coloque de volta depois de instalar o app.

## Desenvolvimento

Ferramentas necessárias:

| Ferramenta | Versão |
|---|---|
| [Go](https://go.dev/dl/) | 1.27 ou mais nova |
| [Node.js](https://nodejs.org/) (com npm) | LTS atual |
| Wails 3 CLI | `go install github.com/wailsapp/wails/v3/cmd/wails3@v3.0.0-beta.22` |
| [NSIS](https://nsis.sourceforge.io/) (`makensis` no PATH) | 3.x, só para gerar o instalador |
| Microsoft Edge | o do Windows, usado pelos testes de interface |

Comandos, na raiz do projeto:

| Ação | Comando |
|---|---|
| Instalar as dependências do front | `cd frontend; npm install` |
| Rodar em desenvolvimento (recarrega sozinho) | `wails3 dev` |
| Build de produção (`bin\musicalizando.exe`) | `wails3 build` |
| Testes Go | `go test ./internal/...` |
| Testes do front | `cd frontend; npm test` |
| Testes de interface | `cd frontend; npm run test:e2e` |

Em desenvolvimento os dados ficam em `%APPDATA%\musicalizando-dev`, separados dos do app instalado.

### Gerar o instalador

```powershell
wails3 package
```

Compila o app de produção e gera `bin\musicalizando-amd64-installer.exe`. A versão do instalador é lida do próprio `.exe`, que é a mesma de `internal/version/version.go`. O script do instalador fica em `build/windows/nsis/project.nsi`.

### Publicar uma versão

Depois do commit e do `git push`, na raiz do projeto (precisa do [GitHub CLI](https://cli.github.com/) autenticado):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\publicar.ps1
```

O script compila, baixa o `.exe` da release anterior e gera o patch entre os dois (`cmd/makepatch`, que confere o patch aplicando antes de publicar), escreve o manifesto `update-X.Y.Z.json` e cria a release `vX.Y.Z` com as novidades do `CHANGELOG.md`. Anexos: `musicalizando.exe`, o manifesto, o patch e, se o `makensis` existir, o instalador.

- `-FullOnly` marca a versão como exceção: o app baixa o `.exe` inteiro em vez do patch.
- `-Fallback` compila com `go build` em vez do `wails3`, para quando o Smart App Control barrar o `.exe` (sai sem instalador).

## Créditos

Dados e bibliotecas de terceiros usados pelo Musicalizando:

- [chords-db](https://github.com/tombatossals/chords-db) — dicionário de acordes (MIT)
- [FluidR3_GM](https://github.com/gleitz/midi-js-soundfonts) — som do violão (CC BY 3.0, via gleitz/midi-js-soundfonts)
- [Wails](https://wails.io) — janela do aplicativo (MIT)
- [Mantine](https://mantine.dev) — componentes da interface (MIT)
