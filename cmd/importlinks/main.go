// Comando de uso único: importa uma lista de links para o repertório, com
// status "none" (sem status). Busca nome e artista de cada link como a tela
// faz, agrupa links da mesma música e ignora o que já está no banco.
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
	"agrega-musicas/internal/textnorm"
)

func main() {
	arquivo := flag.String("file", "", "arquivo com um link por linha")
	banco := flag.String("db", "", "caminho do data.db")
	aplicar := flag.Bool("apply", false, "grava no banco (sem isso, só mostra o que faria)")
	flag.Parse()

	links, err := lerLinks(*arquivo)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("%d links no arquivo\n", len(links))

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

	type musica struct {
		titulo, artista string
		urls            []string
	}
	ordem := []string{}
	agrupadas := map[string]*musica{}
	var repetidos, semInfo int

	for i, url := range links {
		if existentes[url] {
			repetidos++
			continue
		}
		dados, err := info.FetchInfo(ctx, url)
		if err != nil {
			fmt.Printf("  [%d/%d] %s → erro: %v\n", i+1, len(links), url, err)
			semInfo++
			continue
		}
		titulo, artista := strings.TrimSpace(dados.Title), limparArtista(dados.Artist)
		if titulo == "" {
			titulo = url
			semInfo++
		}
		// Agrupa pelo nome da música: o mesmo título vindo do Cifra Club e do
		// Songsterr é a mesma música, com dois links.
		chave := textnorm.Normalize(limparTitulo(titulo))
		if m, ok := agrupadas[chave]; ok {
			m.urls = append(m.urls, url)
			// Fica com o artista mais limpo (o do Cifra Club costuma ser curto).
			if m.artista == "" || (artista != "" && len(artista) < len(m.artista)) {
				m.artista = artista
			}
			if len(titulo) < len(m.titulo) {
				m.titulo = titulo
			}
		} else {
			agrupadas[chave] = &musica{titulo: titulo, artista: artista, urls: []string{url}}
			ordem = append(ordem, chave)
		}
		fmt.Printf("  [%d/%d] %s — %s\n", i+1, len(links), titulo, artista)
		time.Sleep(250 * time.Millisecond) // sem apressar os sites
	}

	fmt.Println("\n--- como vai ficar ---")
	for _, chave := range ordem {
		m := agrupadas[chave]
		fmt.Printf("%-44s %-22s %d link(s)\n", corta(m.titulo, 43), corta(m.artista, 21), len(m.urls))
	}
	fmt.Printf("\n%d músicas (%d links já estavam no repertório, %d sem nome automático)\n", len(ordem), repetidos, semInfo)
	if !*aplicar {
		fmt.Println("(simulação: nada foi gravado; rode com -apply)")
		return
	}

	svc := songs.NewService(songs.NewRepository(sqlDB))
	gravadas := 0
	for _, chave := range ordem {
		m := agrupadas[chave]
		artista := m.artista
		if artista == "" {
			artista = "Desconhecido" // o app exige artista; o usuário ajusta depois
		}
		entrada := songs.Input{Title: corta(m.titulo, 200), Artist: artista, Status: songs.StatusNone}
		for _, u := range m.urls {
			entrada.Links = append(entrada.Links, songs.LinkInput{URL: u})
		}
		if _, err := svc.Create(ctx, entrada); err != nil {
			fmt.Printf("  falhou: %s — %v\n", m.titulo, err)
			continue
		}
		gravadas++
	}
	fmt.Printf("%d músicas gravadas com status \"Sem status\"\n", gravadas)
}

// O Songsterr põe o instrumento no artista: "The Maine - Gtr. 2 - Overdriven
// Guitar". Fica só o que vem antes do primeiro travessão.
func limparArtista(artista string) string {
	limpo, _, _ := strings.Cut(strings.TrimSpace(artista), " - ")
	return strings.TrimSpace(limpo)
}

// Títulos do Songsterr trazem "Solo", "Bass" e afins no fim; para agrupar, o
// que importa é o nome da música.
func limparTitulo(titulo string) string {
	corte := strings.TrimSpace(titulo)
	for _, sufixo := range []string{" Solo", " Bass", " (Acoustic)", " Acoustic"} {
		corte = strings.TrimSuffix(corte, sufixo)
	}
	return corte
}

func corta(texto string, tamanho int) string {
	if len([]rune(texto)) <= tamanho {
		return texto
	}
	return string([]rune(texto)[:tamanho-1]) + "…"
}

func lerLinks(caminho string) ([]string, error) {
	conteudo, err := os.ReadFile(caminho)
	if err != nil {
		return nil, err
	}
	vistos := map[string]bool{}
	var links []string
	for _, linha := range strings.Split(string(conteudo), "\n") {
		linha = strings.TrimSpace(linha)
		if !strings.HasPrefix(linha, "http") || vistos[linha] {
			continue
		}
		vistos[linha] = true
		links = append(links, linha)
	}
	return links, nil
}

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
		urls[url] = true
	}
	return urls, rows.Err()
}
