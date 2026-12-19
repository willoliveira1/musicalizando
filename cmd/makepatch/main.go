// Comando makepatch prepara os anexos de update de uma release (Etapa 31): o
// manifesto update-X.Y.Z.json e, se houver o .exe da release anterior, o patch
// musicalizando-A-to-B.patch. Confere o patch aplicando antes de gravar.
// Usado pelo scripts/publicar.ps1; nunca entra no binário do app.
//
//	go run ./cmd/makepatch -new bin/musicalizando.exe -version 1.16.0 \
//	    -old anterior/musicalizando.exe -old-version 1.15.0 -out dist
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"

	"musicalizando/internal/update"
	"musicalizando/internal/update/delta"
)

func main() {
	newPath := flag.String("new", "", ".exe da versão nova")
	versionFlag := flag.String("version", "", "versão nova (X.Y.Z)")
	oldPath := flag.String("old", "", ".exe publicado na release anterior (opcional)")
	oldVersionFlag := flag.String("old-version", "", "versão da release anterior")
	outDir := flag.String("out", "dist", "pasta de saída")
	fullOnly := flag.Bool("full-only", false, "marca a versão como exceção: o app baixa o .exe inteiro")
	flag.Parse()

	if *newPath == "" || *versionFlag == "" {
		log.Fatal("informe -new e -version")
	}
	v, err := update.ParseVersion(*versionFlag)
	if err != nil {
		log.Fatal(err)
	}

	newData, err := os.ReadFile(*newPath)
	if err != nil {
		log.Fatal(err)
	}
	if err := os.MkdirAll(*outDir, 0o755); err != nil {
		log.Fatal(err)
	}

	m := update.Manifest{
		Version:  v.String(),
		Exe:      update.FileInfo{Name: update.ExeAsset, SHA256: hashOf(newData), Size: int64(len(newData))},
		FullOnly: *fullOnly,
	}

	if *oldPath != "" && !*fullOnly {
		oldV, err := update.ParseVersion(*oldVersionFlag)
		if err != nil {
			log.Fatal("-old-version: ", err)
		}
		if !v.Newer(oldV) {
			log.Fatalf("a versão nova (%s) precisa ser maior que a anterior (%s)", v, oldV)
		}
		oldData, err := os.ReadFile(*oldPath)
		if err != nil {
			log.Fatal(err)
		}

		patch, err := delta.Diff(oldData, newData)
		if err != nil {
			log.Fatal(err)
		}
		// Confere antes de publicar: um patch que não monta o .exe certo
		// faria todo mundo cair no download inteiro.
		check, err := delta.Apply(oldData, patch)
		if err != nil || !bytes.Equal(check, newData) {
			log.Fatalf("o patch gerado não monta o .exe novo: %v", err)
		}

		name := update.PatchAsset(oldV, v)
		if err := os.WriteFile(filepath.Join(*outDir, name), patch, 0o644); err != nil {
			log.Fatal(err)
		}
		m.Patch = &update.PatchInfo{
			From:       oldV.String(),
			FromSHA256: hashOf(oldData),
			Name:       name,
			SHA256:     hashOf(patch),
			Size:       int64(len(patch)),
		}
		fmt.Printf("patch: %s (%.0f KB; o .exe tem %.1f MB)\n", name, float64(len(patch))/1024, float64(len(newData))/(1<<20))
	}

	data, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		log.Fatal(err)
	}
	manifestPath := filepath.Join(*outDir, update.ManifestAsset(v))
	if err := os.WriteFile(manifestPath, append(data, '\n'), 0o644); err != nil {
		log.Fatal(err)
	}
	fmt.Println("manifesto:", manifestPath)
}

func hashOf(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}
