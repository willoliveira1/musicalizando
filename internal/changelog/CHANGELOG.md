# Novidades

Escrito do ponto de vista de quem usa o app. Este arquivo é a fonte única: o
app o lê embutido no binário e mostra em Configurações → Sobre.

Formato (o app depende dele): um cabeçalho `## <versão> — <data>` por versão e,
abaixo, uma lista de itens começando com `- `. Sem negrito e sem subtítulos
dentro dos itens, que apareceriam como `**` na tela.

## 1.15.3 — 2026-12-27

- "Atualizar e reiniciar" não fica mais parado em "Reiniciando…": a versão nova espera a antiga fechar antes de abrir. Se a antiga travar ao fechar, ela é encerrada depois de 15 segundos.
- O selo "nova versão" da barra lateral abre as Configurações já na seção Atualizações, com o botão à vista.

## 1.15.2 — 2026-12-19

- Clicar várias vezes seguidas em "Aumentar o zoom" (ou apertar Ctrl+= repetido) agora sobe um passo a cada clique. Antes, um clique dado enquanto o anterior ainda era gravado se perdia, e o zoom ficava um passo abaixo.

## 1.15.1 — 2026-12-19

- Versão de teste da atualização pelo app: nenhuma mudança no uso. Se você chegou aqui pelo "Atualizar e reiniciar", a atualização funcionou.

## 1.15.0 — 2026-12-19

- O app avisa quando sai uma versão nova: aparece um selo "nova versão" ao lado da versão, na barra lateral.
- Em Configurações → Sobre, o botão "Verificar atualizações" procura versões novas e mostra as novidades de cada uma antes de você decidir.
- "Atualizar e reiniciar" baixa só o que mudou (algumas centenas de KB em vez do app inteiro), troca o aplicativo e abre a versão nova. Seus dados não são tocados.
- Antes de trocar, o app confere que a versão nova abre; se o Windows bloquear, nada muda e a versão atual continua funcionando.

## 1.14.0 — 2026-12-15

- O app agora se chama Musicalizando. O nome novo aparece na janela, na barra lateral, nos atalhos e na tela Sobre.
- O atalho e a instalação com o nome antigo são removidos sozinhos na hora de instalar, para não ficarem dois aplicativos no menu Iniciar.
- Seu repertório, suas tablaturas, suas formas de acorde e suas configurações continuam os mesmos: os dados foram levados para a pasta nova.

## 1.13.2 — 2026-11-22

- O ícone do app na barra de título e na barra de tarefas voltou a ter desenho: os tamanhos pequenos (16, 20, 24 e 32 px) são desenhados à parte, com as cordas em pixels inteiros, em vez de encolher o desenho grande e virar um borrão.

## 1.13.1 — 2026-11-22

- O rodapé da barra lateral mostra só a versão; o "API ok" ao lado saiu.

## 1.13.0 — 2026-11-22

- Com a barra lateral recolhida, é o próprio logo que a abre: o ícone de expandir saiu, e a barra estreita ficou com um ícone a menos.
- Os créditos das bibliotecas saíram de Configurações → Sobre e passaram a viver só no README do projeto.

## 1.12.0 — 2026-11-22

- Botão novo no cabeçalho da lista do Repertório por cima do site: ele alterna a ordem entre o nome da música e o nome do artista, e a lista completa segue a mesma escolha.
- O nome do artista nessa lista ficou maior e mais claro, na mesma altura do nome da música.
- O app instalado deixou de abrir uma janela de terminal junto com a janela principal.

## 1.11.0 — 2026-11-22

- O aviso do Songsterr que para a música para vender o Plus voltou a ser dispensado sozinho. O site passou a exigir um clique de gente de verdade ali, então agora quem clica é o app, e não mais um script dentro da página.
- Link do Ultimate Guitar copiado sem o nome da música (".../tab/6077507") passa a ser reconhecido: o nome e o artista vêm do título da página.
- O título na barra lateral deixou de quebrar em duas linhas ao lado do logo.

## 1.10.0 — 2026-11-21

- A mesma música deixa de entrar duas vezes por causa de acento ou pontuação: cadastrar "Admiravel Chip Novo" quando já existe "Admirável Chip Novo" do mesmo artista acrescenta o link na que já está lá.
- O mesmo vale para o artista: "blink-182", "Blink 182" e "Blink-182" passam a ser um só, com uma grafia só na lista.
- As músicas que já estavam repetidas no seu repertório foram juntadas, ficando com a grafia acentuada, todos os links e o status mais avançado.
- Passar o mouse no ícone da barra lateral já recolhe e expande, sem precisar clicar.
- Logo novo no ícone do app e na barra lateral.
- O Chordify passou a abrir numa janela própria sem nenhum remendo do app por cima, que era o que podia atrapalhar a verificação "não sou um robô".
- Cada remendo do app (cookies do Cifra Club, popups do Songsterr) só entra no site a que ele serve; os demais sites ficam intocados.

## 1.9.0 — 2026-10-03

- No Songsterr, o aviso que para a música para vender o Plus é dispensado sozinho: o app clica em "continuar com pausas de sincronização" por você.
- A enquete do Songsterr que cobre a barra do player também é fechada sozinha.

## 1.8.1 — 2026-09-29

- Com abas abertas, clique duplo em "Repertório" abre a lista completa direto, sem passar pela gaveta.

## 1.8.0 — 2026-09-29

- Zoom nas páginas abertas: botões − e + na barra de abas e os atalhos Ctrl+= , Ctrl+− e Ctrl+0.
- Cada site guarda o seu zoom: a cifra pode ficar em 130% enquanto o vídeo segue em 100%.
- O zoom vale também nos sites que abrem em janela colada, como o Ultimate Guitar.
- A ordenação escolhida no Repertório passa a ser lembrada ao sair e voltar para a tela.
- A gaveta do Repertório usa a mesma ordenação da lista completa.

## 1.7.1 — 2026-09-27

- Na pauta, o cursor passou a ficar onde a próxima nota vai cair, e não no traço logo depois da última nota.
- O azul do cursor ficou bem mais visível no fundo escuro.
- Clicar em qualquer ponto de uma coluna da pauta leva o cursor até ela, e não só em cima do número.
- Clicar no vazio da pauta leva o cursor ao fim dela. As duas coisas valem também ao clicar numa pauta diferente.
- No Repertório, os links viram ícones na lista completa: o nome da música deixou de quebrar em duas linhas.
- Ukulele: as três formas de Bmadd9 estavam erradas (eram as de Amadd9 copiadas sem transpor) e foram corrigidas. As outras 1.041 formas passaram na conferência.

## 1.7.0 — 2026-09-27

- Tablaturas de baixo e de ukulele, com 4 cordas e as afinações de cada um.
- A tablatura de baixo toca com som de baixo, empacotado no app (funciona sem internet).
- Trocar o instrumento de uma tablatura pronta avisa antes, quando as notas das cordas que somem seriam perdidas.
- Acordes de ukulele: dicionário próprio, com os diagramas de 4 cordas, as notas e o som na afinação do instrumento.
- O baixo não entra na tela de Acordes: não existe dicionário conferido de acordes de baixo, e na prática baixista toca notas, não formas.

## 1.6.0 — 2026-09-26

- O menu lateral virou seu: arraste Repertório, Acordes e Tablaturas para cima ou para baixo para trocar a ordem.
- Em Configurações, o cartão "Menu lateral" desliga as telas que você não usa. Elas somem do menu, mas continuam funcionando por link ou atalho.
- "Configurações" fica sempre no fim do menu, para não haver como ficar sem saída.

## 1.5.0 — 2026-09-26

- A tela Sobre passou a mostrar o que mudou em cada versão do app.

## 1.4.1 — 2026-09-26

- Corrigir uma forma do dicionário de acordes deixou de apagar o que é seu: formas próprias, escondidas e favoritas sobrevivem. Antes, a próxima correção levaria tudo junto.
- Arrumações por baixo do capô, sem mudança na tela.

## 1.4.0 — 2026-09-26

- No Repertório, clicar em qualquer lugar da linha abre a música, na lista completa e na gaveta. Os botões de status, estilo, links, editar e excluir continuam com a função deles.

## 1.3.0 — 2026-09-26

- Ultimate Guitar, Songsterr e outros sites que proíbem ser embutidos passaram a abrir dentro da janela do app, e não mais no navegador.
- Os cookies passaram a funcionar nos sites embutidos: o aviso de cookies do Cifra Club não volta mais e a escolha de versão do site gruda.
- Configurações ganhou a opção de usar a versão atual ou a anterior do Cifra Club.
- Tema escuro nos sites: quem tem tema escuro passa a abrir escuro, e quem não tem é escurecido pelo app.
- Acordes: dá para editar, esconder e favoritar qualquer forma, com a opção de voltar ao original.
- Acordes: 20 formas corrigidas, entre as três apontadas por você (C, C# e D) e 17 achadas na revisão, que tocavam nota fora do acorde, ficavam sem a tônica ou erravam o baixo.
- Repertório: trocar o status direto pela lista, sem abrir a edição.
- Repertório: novo estado "Sem status", com filtro próprio, para as músicas importadas em lote.
- Repertório: coluna de estilo musical, com menu na lista e sugestão no cadastro.
- Repertório: ordenar clicando nos cabeçalhos Música, Artista, Status e Estilo, crescente ou decrescente.
- Repertório: 63 músicas importadas de uma vez a partir da sua lista de links.
- Tablaturas: "Stave" virou "Pauta", o cursor no fim da linha parou de ocupar dois caracteres e os campos de BPM e casa inicial passaram a aceitar digitação.
- As versões 1.1.0 e 1.2.0 não existiram: a numeração, que estava parada na 1.0.0, foi acertada de uma vez aqui.

## 1.0.0 — 2026-09-20

- Primeira versão instalável, com ícone, tela Sobre e instalador.
- Repertório de músicas com links, busca e status.
- Cifra Club e YouTube abrindo em abas dentro da janela do app.
- Dicionário de acordes com diagramas, notas, intervalos e som.
- Editor de tablaturas com digitação pelo teclado, seleção, desfazer, exportar, importar e reprodução com BPM ajustável.
- Backup automático numa pasta à sua escolha, com restauração pela tela de Configurações.
