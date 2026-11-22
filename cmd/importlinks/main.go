// Comando de uso único: importa uma lista de links para o repertório, com
// status "none" (sem status). Agrupa os links da mesma música, ignora o que
// já está no banco e deixa o serviço decidir se a música nasce ou se os links
// entram numa que já existe.
//
// Cada linha do arquivo é um link, e pode trazer o nome e o artista já
// prontos, separados por TAB:
//
//	https://www.cifraclub.com.br/lagum/oi/	Oi	Lagum
//	https://www.songsterr.com/a/wsa/sum-41-fat-lip-tab-s85573
//
// Sem nome e artista, eles são buscados no site, como a tela faz.
package main

import (
	"context"
	"database/sql"
	"flag"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"agrega-musicas/internal/db"
	"agrega-musicas/internal/linkinfo"
	"agrega-musicas/internal/songs"
)

func main() {
	arquivo := flag.String("file", "", "arquivo com um link por linha (opcionalmente URL<TAB>título<TAB>artista)")
	banco := flag.String("db", "", "caminho do data.db")
	aplicar := flag.Bool("apply", false, "grava no banco (sem isso, só mostra o que faria)")
	flag.Parse()

	linhas, err := lerEntradas(*arquivo)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("%d links no arquivo\n", len(linhas))

	sqlDB, err := db.Open(*banco)
	if err != nil {
		log.Fatal(err)
	}
	defer sqlDB.Close()

	existentes, err := urlsExistentes(sqlDB)
	if err != nil {
		log.Fatal(err)
	}

	info := linkinfo.NewService()
	ctx := context.Background()

	var novas []entrada
	var repetidos, semInfo int

	for i, linha := range linhas {
		if existentes[linkinfo.CanonicalKey(linha.URL)] {
			repetidos++
			continue
		}

		// Arquivo que já traz nome e artista não precisa de ida ao site.
		if linha.Titulo == "" {
			dados, err := info.FetchInfo(ctx, linha.URL)
			if err != nil {
				fmt.Printf("  [%d/%d] %s → erro: %v\n", i+1, len(linhas), linha.URL, err)
				semInfo++
				continue
			}
			linha.Titulo, linha.Artista = strings.TrimSpace(dados.Title), dados.Artist
			if linha.Titulo == "" {
				// Site que não deixa ler a página (Chordify): o fim do
				// endereço ainda dá um nome legível, melhor do que gravar a
				// URL no lugar do nome (Etapa 29).
				linha.Titulo = linkinfo.TitleFromSlug(linha.URL)
				semInfo++
			}
			time.Sleep(250 * time.Millisecond) // sem apressar os sites
		}
		fmt.Printf("  [%d/%d] %s — %s\n", i+1, len(linhas), linha.Titulo, linha.Artista)
		novas = append(novas, linha)
	}

	musicas := agrupar(novas)

	fmt.Println("\n--- como vai ficar ---")
	for _, m := range musicas {
		fmt.Printf("%-44s %-22s %d link(s)\n", corta(m.titulo, 43), corta(m.artista, 21), len(m.urls))
	}
	fmt.Printf("\n%d músicas (%d links já estavam no repertório, %d sem nome automático)\n",
		len(musicas), repetidos, semInfo)
	if !*aplicar {
		fmt.Println("(simulação: nada foi gravado; rode com -apply)")
		return
	}

	svc := songs.NewService(songs.NewRepository(sqlDB))
	var criadas, juntadas int
	for _, m := range musicas {
		artista := m.artista
		if artista == "" {
			artista = "Desconhecido" // o app exige artista; o usuário ajusta depois
		}
		entrada := songs.Input{Title: corta(m.titulo, 200), Artist: artista, Status: songs.StatusNone}
		for _, u := range m.urls {
			entrada.Links = append(entrada.Links, songs.LinkInput{URL: u})
		}
		song, juntou, err := svc.Create(ctx, entrada)
		if err != nil {
			fmt.Printf("  falhou: %s — %v\n", m.titulo, err)
			continue
		}
		if juntou {
			fmt.Printf("  link(s) de %q foram para %q, que já existia\n", m.titulo, song.Title)
			juntadas++
			continue
		}
		criadas++
	}
	fmt.Printf("%d músicas novas com status \"Sem status\"; %d grupos entraram em música já cadastrada\n",
		criadas, juntadas)
}

func corta(texto string, tamanho int) string {
	if len([]rune(texto)) <= tamanho {
		return texto
	}
	return string([]rune(texto)[:tamanho-1]) + "…"
}

// lerEntradas aceita "URL", "URL<TAB>título" e "URL<TAB>título<TAB>artista",
// descartando linhas repetidas pela identidade do link.
func lerEntradas(caminho string) ([]entrada, error) {
	conteudo, err := os.ReadFile(caminho)
	if err != nil {
		return nil, err
	}

	vistos := map[string]bool{}
	var linhas []entrada
	for _, linha := range strings.Split(string(conteudo), "\n") {
		campos := strings.Split(strings.TrimSpace(linha), "\t")
		url := strings.TrimSpace(campos[0])
		if !strings.HasPrefix(url, "http") || vistos[linkinfo.CanonicalKey(url)] {
			continue
		}
		vistos[linkinfo.CanonicalKey(url)] = true

		e := entrada{URL: url}
		if len(campos) > 1 {
			e.Titulo = strings.TrimSpace(campos[1])
		}
		if len(campos) > 2 {
			e.Artista = strings.TrimSpace(campos[2])
		}
		linhas = append(linhas, e)
	}
	return linhas, nil
}

// urlsExistentes devolve a identidade dos links já cadastrados — não o texto
// deles: ".../contramao/?columns=true" e ".../contramao/" são o mesmo link.
func urlsExistentes(sqlDB *sql.DB) (map[string]bool, error) {
	rows, err := sqlDB.Query(`SELECT url FROM song_links`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	urls := map[string]bool{}
	for rows.Next() {
		var url string
		if err := rows.Scan(&url); err != nil {
			return nil, err
		}
		urls[linkinfo.CanonicalKey(url)] = true
	}
	return urls, rows.Err()
}
