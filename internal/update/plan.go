package update

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"sort"
)

// Nomes dos anexos de cada release (o scripts/publicar.ps1 escreve os mesmos).
const (
	ExeAsset = "musicalizando.exe"
)

// ManifestAsset é o nome do manifesto da versão v.
func ManifestAsset(v Version) string { return "update-" + v.String() + ".json" }

// PatchAsset é o nome do patch de from para to.
func PatchAsset(from, to Version) string {
	return "musicalizando-" + from.String() + "-to-" + to.String() + ".patch"
}

// Manifest descreve uma release: o .exe que ela entrega e, quando há, o patch
// a partir da release anterior. É gerado pelo cmd/makepatch.
type Manifest struct {
	Version  string     `json:"version"`
	Exe      FileInfo   `json:"exe"`
	Patch    *PatchInfo `json:"patch,omitempty"`
	FullOnly bool       `json:"fullOnly"` // exceção: esta versão não se monta por patch
}

type FileInfo struct {
	Name   string `json:"name"`
	SHA256 string `json:"sha256"`
	Size   int64  `json:"size"`
}

type PatchInfo struct {
	From       string `json:"from"`       // versão de origem
	FromSHA256 string `json:"fromSha256"` // hash do .exe de origem
	Name       string `json:"name"`
	SHA256     string `json:"sha256"` // hash do próprio patch
	Size       int64  `json:"size"`
}

// Modos de atualização.
const (
	ModePatch = "patch"
	ModeFull  = "full"
)

// Plan é como sair da versão em uso para a mais nova.
type Plan struct {
	Current Version
	Latest  Version
	Mode    string
	// Patches, em ordem, quando Mode = ModePatch.
	Patches []PatchStep
	// O .exe inteiro da mais nova: usado quando Mode = ModeFull, e como
	// reserva se algum patch falhar na hora.
	Full         FullStep
	DownloadSize int64
	// Por que não deu patch (vai para o log).
	FallbackReason string
	// As releases mais novas que a em uso, da mais nova para a mais velha
	// (as novidades de todas aparecem na tela).
	Newer []Release
}

type PatchStep struct {
	To      Version
	URL     string
	SHA256  string // do patch
	FromSHA string // do .exe de antes
	ToSHA   string // do .exe montado
	Size    int64
}

type FullStep struct {
	URL    string
	SHA256 string
	Size   int64
}

// manifestMax limita o download do manifesto: ele tem poucas centenas de bytes.
const manifestMax = 64 << 10

// BuildPlan monta o plano. Devolve nil quando a versão em uso já é a mais
// nova. currentSHA é o hash do .exe em uso.
func BuildPlan(ctx context.Context, src Source, current Version, currentSHA string) (*Plan, error) {
	releases, err := src.Releases(ctx)
	if err != nil {
		return nil, err
	}

	// Só as mais novas que a em uso e completas (com manifesto e .exe).
	type completa struct {
		rel Release
		man Manifest
	}
	var novas []completa
	for _, r := range releases {
		if !r.Version.Newer(current) {
			continue
		}
		m, err := fetchManifest(ctx, src, r)
		if err != nil {
			slog.Warn("update: release incompleta ignorada", "version", r.Version.String(), "reason", err.Error())
			continue
		}
		novas = append(novas, completa{r, m})
	}
	if len(novas) == 0 {
		return nil, nil
	}
	sort.Slice(novas, func(i, j int) bool { return novas[i].rel.Version.Compare(novas[j].rel.Version) < 0 })

	latest := novas[len(novas)-1]
	plan := &Plan{
		Current: current,
		Latest:  latest.rel.Version,
		Full: FullStep{
			URL:    latest.rel.Assets[ExeAsset].URL,
			SHA256: latest.man.Exe.SHA256,
			Size:   latest.man.Exe.Size,
		},
	}
	for i := len(novas) - 1; i >= 0; i-- {
		plan.Newer = append(plan.Newer, novas[i].rel)
	}

	// A corrente de patches: cada um parte exatamente do .exe anterior.
	prevV, prevSHA := current, currentSHA
	var total int64
	for _, n := range novas {
		reason := ""
		p := n.man.Patch
		patchAsset, temPatch := Asset{}, false
		if p != nil {
			patchAsset, temPatch = n.rel.Assets[p.Name]
		}
		switch {
		case n.man.FullOnly:
			reason = fmt.Sprintf("a versão %s exige o .exe inteiro", n.rel.Version)
		case p == nil || !temPatch:
			reason = fmt.Sprintf("a versão %s não tem patch", n.rel.Version)
		case p.From != prevV.String():
			reason = fmt.Sprintf("o patch da %s parte da %s, não da %s", n.rel.Version, p.From, prevV)
		case p.FromSHA256 != prevSHA:
			reason = fmt.Sprintf("o .exe da %s não é o que o patch da %s espera", prevV, n.rel.Version)
		}
		if reason != "" {
			plan.Mode = ModeFull
			plan.Patches = nil
			plan.DownloadSize = plan.Full.Size
			plan.FallbackReason = reason
			return plan, nil
		}

		plan.Patches = append(plan.Patches, PatchStep{
			To:      n.rel.Version,
			URL:     patchAsset.URL,
			SHA256:  p.SHA256,
			FromSHA: prevSHA,
			ToSHA:   n.man.Exe.SHA256,
			Size:    p.Size,
		})
		total += p.Size
		prevV, prevSHA = n.rel.Version, n.man.Exe.SHA256
	}

	plan.Mode = ModePatch
	plan.DownloadSize = total
	return plan, nil
}

func fetchManifest(ctx context.Context, src Source, r Release) (Manifest, error) {
	var m Manifest
	ma, ok := r.Assets[ManifestAsset(r.Version)]
	if !ok {
		return m, fmt.Errorf("sem %s", ManifestAsset(r.Version))
	}
	if _, ok := r.Assets[ExeAsset]; !ok {
		return m, fmt.Errorf("sem %s", ExeAsset)
	}
	data, err := src.Fetch(ctx, ma.URL, manifestMax)
	if err != nil {
		return m, err
	}
	if err := json.Unmarshal(data, &m); err != nil {
		return m, fmt.Errorf("manifesto inválido: %w", err)
	}
	if m.Version != r.Version.String() || len(m.Exe.SHA256) != 64 || m.Exe.Size <= 0 {
		return m, fmt.Errorf("manifesto não confere com a release")
	}
	return m, nil
}
