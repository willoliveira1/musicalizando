// Comando de uso único (Etapa 27): junta as músicas que são a mesma escritas
// de jeitos diferentes — "Admiravel Chip Novo" e "Admirável Chip Novo", "E As
// Frases" e "E As Frases?" — e unifica a grafia dos artistas.
//
// A regra de equivalência é a mesma do cadastro (textnorm.Key): sem acento,
// sem caixa e sem pontuação. Sem -apply, só mostra o que faria.
//
//	go run ./cmd/juntarduplicadas -db "%APPDATA%\agrega-musicas\data.db"
package main

import (
	"database/sql"
	"flag"
	"fmt"
	"log"
	"sort"

	"agrega-musicas/internal/db"
	"agrega-musicas/internal/linkinfo"
	"agrega-musicas/internal/textnorm"
)

type song struct {
	ID      int64
	Title   string
	Artist  string
	Status  string
	Genre   string
	Notes   string
	Created string
}

func main() {
	banco := flag.String("db", "", "caminho do data.db")
	aplicar := flag.Bool("apply", false, "grava no banco (sem isso, só mostra o que faria)")
	flag.Parse()

	sqlDB, err := db.Open(*banco)
	if err != nil {
		log.Fatal(err)
	}
	defer sqlDB.Close()

	musicas, err := lerMusicas(sqlDB)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("%d músicas no repertório\n\n", len(musicas))

	grupos := agruparDuplicadas(musicas)
	fmt.Println("--- músicas que viram uma só ---")
	for _, grupo := range grupos {
		fica := escolherQueFica(grupo)
		fmt.Printf("  %q de %s  ←  ", fica.Title, fica.Artist)
		for _, m := range grupo {
			if m.ID != fica.ID {
				fmt.Printf("#%d %q (%s)  ", m.ID, m.Title, m.Status)
			}
		}
		fmt.Println()
	}
	if len(grupos) == 0 {
		fmt.Println("  (nenhuma)")
	}

	grafias := grafiasDeArtista(musicas)
	fmt.Println("\n--- artistas que passam a ter uma grafia só ---")
	for _, g := range grafias {
		fmt.Printf("  %q  ←  %v\n", g.fica, g.outras)
	}
	if len(grafias) == 0 {
		fmt.Println("  (nenhum)")
	}

	if !*aplicar {
		fmt.Println("\n(simulação: nada foi gravado; rode com -apply)")
		return
	}

	juntadas, err := aplicarJuncao(sqlDB, grupos, grafias)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("\n%d músicas apagadas por terem virado outra; %d artistas unificados\n", juntadas, len(grafias))
}

func lerMusicas(sqlDB *sql.DB) ([]song, error) {
	rows, err := sqlDB.Query(`
		SELECT id, title, artist, status, genre, notes, created_at FROM songs ORDER BY id
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var musicas []song
	for rows.Next() {
		var m song
		if err := rows.Scan(&m.ID, &m.Title, &m.Artist, &m.Status, &m.Genre, &m.Notes, &m.Created); err != nil {
			return nil, err
		}
		musicas = append(musicas, m)
	}
	return musicas, rows.Err()
}

// agruparDuplicadas devolve só os grupos com mais de uma música, na ordem dos
// ids, para a saída ser a mesma a cada execução.
func agruparDuplicadas(musicas []song) [][]song {
	porChave := map[string][]song{}
	var ordem []string
	for _, m := range musicas {
		chave := textnorm.Key(m.Title) + "\x00" + textnorm.Key(m.Artist)
		if _, visto := porChave[chave]; !visto {
			ordem = append(ordem, chave)
		}
		porChave[chave] = append(porChave[chave], m)
	}

	var grupos [][]song
	for _, chave := range ordem {
		if len(porChave[chave]) > 1 {
			grupos = append(grupos, porChave[chave])
		}
	}
	return grupos
}

// escolherQueFica devolve a música que sobrevive ao grupo, já com o título, o
// status, o estilo e as anotações finais. O id é o da mais antiga: é ela que
// fica no banco, para quem já tinha essa música aberta não perder a linha.
func escolherQueFica(grupo []song) song {
	fica := grupo[0]
	for _, m := range grupo[1:] {
		if m.ID < fica.ID {
			fica = m
		}
	}

	titulos, artistas, status, notas := []string{}, []string{}, []string{}, []string{}
	for _, m := range grupo {
		titulos = append(titulos, m.Title)
		artistas = append(artistas, m.Artist)
		status = append(status, m.Status)
		notas = append(notas, m.Notes)
		if fica.Genre == "" {
			fica.Genre = m.Genre
		}
	}
	fica.Title = melhorGrafia(titulos)
	fica.Artist = melhorGrafia(artistas)
	fica.Status = statusMaisAvancado(status)
	fica.Notes = juntarNotas(notas)
	return fica
}

type grafiaArtista struct {
	fica   string
	outras []string
}

// grafiasDeArtista acha os artistas escritos de mais de um jeito ("Blink 182",
// "Blink-182" e "blink-182") e diz qual grafia deve ficar.
func grafiasDeArtista(musicas []song) []grafiaArtista {
	porChave := map[string][]string{}
	var ordem []string
	for _, m := range musicas {
		chave := textnorm.Key(m.Artist)
		if _, visto := porChave[chave]; !visto {
			ordem = append(ordem, chave)
		}
		if !contem(porChave[chave], m.Artist) {
			porChave[chave] = append(porChave[chave], m.Artist)
		}
	}

	var grafias []grafiaArtista
	for _, chave := range ordem {
		opcoes := porChave[chave]
		if len(opcoes) < 2 {
			continue
		}
		fica := melhorGrafia(opcoes)
		var outras []string
		for _, o := range opcoes {
			if o != fica {
				outras = append(outras, o)
			}
		}
		sort.Strings(outras)
		grafias = append(grafias, grafiaArtista{fica: fica, outras: outras})
	}
	return grafias
}

func contem(lista []string, texto string) bool {
	for _, item := range lista {
		if item == texto {
			return true
		}
	}
	return false
}

// aplicarJuncao grava tudo numa transação: ou o repertório inteiro fica
// arrumado, ou nada muda.
func aplicarJuncao(sqlDB *sql.DB, grupos [][]song, grafias []grafiaArtista) (int, error) {
	tx, err := sqlDB.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	apagadas := 0
	for _, grupo := range grupos {
		fica := escolherQueFica(grupo)

		// Os links das outras passam para a que fica, sem repetir endereço.
		jaTem, err := chavesDosLinks(tx, fica.ID)
		if err != nil {
			return 0, err
		}
		proxima, err := proximaPosicao(tx, fica.ID)
		if err != nil {
			return 0, err
		}

		for _, m := range grupo {
			if m.ID == fica.ID {
				continue
			}
			links, err := linksDe(tx, m.ID)
			if err != nil {
				return 0, err
			}
			for _, l := range links {
				chave := linkinfo.CanonicalKey(l.url)
				if jaTem[chave] {
					continue
				}
				jaTem[chave] = true
				if _, err := tx.Exec(
					"INSERT INTO song_links (song_id, url, provider, position) VALUES (?, ?, ?, ?)",
					fica.ID, l.url, l.provider, proxima,
				); err != nil {
					return 0, err
				}
				proxima++
			}
			if _, err := tx.Exec("DELETE FROM songs WHERE id = ?", m.ID); err != nil {
				return 0, err
			}
			if _, err := tx.Exec("DELETE FROM song_links WHERE song_id = ?", m.ID); err != nil {
				return 0, err
			}
			apagadas++
		}

		if err := gravarMusica(tx, fica); err != nil {
			return 0, err
		}
	}

	for _, g := range grafias {
		for _, outra := range g.outras {
			if _, err := tx.Exec(`
				UPDATE songs
				SET artist = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
				WHERE artist = ?
			`, g.fica, outra); err != nil {
				return 0, err
			}
		}
	}

	// A busca guarda título + artista normalizados; depois de mexer nos dois,
	// ela é refeita para todo mundo.
	if err := refazerBusca(tx); err != nil {
		return 0, err
	}

	return apagadas, tx.Commit()
}

type link struct {
	url      string
	provider string
}

func linksDe(tx *sql.Tx, songID int64) ([]link, error) {
	rows, err := tx.Query("SELECT url, provider FROM song_links WHERE song_id = ? ORDER BY position", songID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var links []link
	for rows.Next() {
		var l link
		if err := rows.Scan(&l.url, &l.provider); err != nil {
			return nil, err
		}
		links = append(links, l)
	}
	return links, rows.Err()
}

func chavesDosLinks(tx *sql.Tx, songID int64) (map[string]bool, error) {
	links, err := linksDe(tx, songID)
	if err != nil {
		return nil, err
	}
	chaves := map[string]bool{}
	for _, l := range links {
		chaves[linkinfo.CanonicalKey(l.url)] = true
	}
	return chaves, nil
}

func proximaPosicao(tx *sql.Tx, songID int64) (int, error) {
	var proxima int
	err := tx.QueryRow(
		"SELECT COALESCE(MAX(position) + 1, 0) FROM song_links WHERE song_id = ?", songID,
	).Scan(&proxima)
	return proxima, err
}

func gravarMusica(tx *sql.Tx, m song) error {
	_, err := tx.Exec(`
		UPDATE songs
		SET title = ?, artist = ?, status = ?, genre = ?, notes = ?,
		    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
		WHERE id = ?
	`, m.Title, m.Artist, m.Status, m.Genre, m.Notes, m.ID)
	return err
}

func refazerBusca(tx *sql.Tx) error {
	rows, err := tx.Query("SELECT id, title, artist FROM songs")
	if err != nil {
		return err
	}
	type linha struct {
		id            int64
		title, artist string
	}
	var linhas []linha
	for rows.Next() {
		var l linha
		if err := rows.Scan(&l.id, &l.title, &l.artist); err != nil {
			rows.Close()
			return err
		}
		linhas = append(linhas, l)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}

	for _, l := range linhas {
		if _, err := tx.Exec("UPDATE songs SET search_text = ? WHERE id = ?",
			textnorm.Normalize(l.title+" "+l.artist), l.id); err != nil {
			return err
		}
	}
	return nil
}
