package update

import (
	"context"
	"errors"
	"log/slog"
	"sync"

	"musicalizando/internal/apperr"
	"musicalizando/internal/changelog"
)

// Situações da verificação.
const (
	StatusChecking  = "checking"
	StatusCurrent   = "current"
	StatusAvailable = "available"
	StatusError     = "error"
)

// Result é o que a tela recebe.
type Result struct {
	Status       string              `json:"status"`
	Current      string              `json:"current"`
	Latest       string              `json:"latest,omitempty"`
	Mode         string              `json:"mode,omitempty"`
	DownloadSize int64               `json:"downloadSize,omitempty"`
	Releases     []changelog.Release `json:"releases,omitempty"`
	Message      string              `json:"message,omitempty"`
	// CanApply é falso no build de desenvolvimento: só o app instalado troca o
	// próprio .exe.
	CanApply bool `json:"canApply"`
}

// Config são as dependências do serviço.
type Config struct {
	Source  Source
	ExePath string // o .exe em uso, lido na abertura do app
	Current string // internal/version
	// CanApply liga a troca do .exe: só no build de produção, para o
	// wails3 dev nunca mexer em bin\.
	CanApply bool
}

type Service struct {
	cfg     Config
	current Version

	mu       sync.Mutex
	last     Result
	plan     *Plan
	applying bool
}

func NewService(cfg Config) *Service {
	if cfg.Source == nil {
		cfg.Source = StaticSource{}
	}
	cur, err := ParseVersion(cfg.Current)
	if err != nil {
		slog.Error("update: versão do app fora do formato", "version", cfg.Current)
	}
	return &Service{
		cfg:     cfg,
		current: cur,
		last:    Result{Status: StatusChecking, Current: cfg.Current, CanApply: cfg.CanApply},
	}
}

// StartupCheck faz a verificação discreta da abertura, em segundo plano.
func (s *Service) StartupCheck(ctx context.Context) {
	go s.Check(ctx)
}

// Status devolve a última verificação.
func (s *Service) Status() Result {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.last
}

// Check consulta as releases e guarda o resultado.
func (s *Service) Check(ctx context.Context) Result {
	res := Result{Current: s.cfg.Current, CanApply: s.cfg.CanApply}

	sha := ""
	if s.cfg.ExePath != "" {
		if h, err := FileSHA256(s.cfg.ExePath); err == nil {
			sha = h
		} else {
			slog.Warn("update: não foi possível ler o .exe em uso", "error", err)
		}
	}

	plan, err := BuildPlan(ctx, s.cfg.Source, s.current, sha)
	switch {
	case err != nil:
		res.Status = StatusError
		var netErr *ErrNetwork
		if errors.As(err, &netErr) {
			res.Message = netErr.Message
		} else {
			res.Message = "Não foi possível verificar atualizações."
		}
	case plan == nil:
		res.Status = StatusCurrent
	default:
		res.Status = StatusAvailable
		res.Latest = plan.Latest.String()
		res.Mode = plan.Mode
		res.DownloadSize = plan.DownloadSize
		for _, r := range plan.Newer {
			res.Releases = append(res.Releases, notesFor(r))
		}
		if plan.FallbackReason != "" {
			slog.Info("update: sem patch, vai o .exe inteiro", "reason", plan.FallbackReason)
		}
	}
	slog.Info("update: verificação", "status", res.Status, "current", res.Current, "latest", res.Latest, "mode", res.Mode, "size", res.DownloadSize)

	s.mu.Lock()
	s.last = res
	s.plan = plan
	s.mu.Unlock()
	return res
}

// notesFor lê as novidades do corpo da release, que é a seção da versão no
// CHANGELOG.md ("## X.Y.Z — data" e itens "- ").
func notesFor(r Release) changelog.Release {
	for _, n := range changelog.Parse(r.Notes) {
		if n.Version == r.Version.String() {
			return n
		}
	}
	return changelog.Release{Version: r.Version.String(), Date: dateOf(r.PublishedAt), Changes: []string{}}
}

func dateOf(publishedAt string) string {
	if len(publishedAt) >= 10 {
		return publishedAt[:10]
	}
	return publishedAt
}

// Apply baixa a versão nova e troca o .exe. Com sucesso, falta só reiniciar.
func (s *Service) Apply(ctx context.Context) error {
	if !s.cfg.CanApply {
		return apperr.Conflict("A atualização só funciona no app instalado, não no modo de desenvolvimento.")
	}

	s.mu.Lock()
	plan := s.plan
	if plan == nil {
		s.mu.Unlock()
		return apperr.Conflict("Nenhuma atualização disponível. Verifique de novo.")
	}
	if s.applying {
		s.mu.Unlock()
		return apperr.Conflict("A atualização já está em andamento.")
	}
	s.applying = true
	s.mu.Unlock()

	defer func() {
		s.mu.Lock()
		s.applying = false
		s.mu.Unlock()
	}()

	data, mode, err := assemble(ctx, s.cfg.Source, plan, s.cfg.ExePath)
	if err != nil {
		slog.Error("update: falha ao baixar", "error", err)
		var netErr *ErrNetwork
		if errors.As(err, &netErr) {
			return apperr.Conflict(netErr.Message)
		}
		return apperr.Conflict("Não foi possível baixar a versão nova: " + err.Error())
	}
	slog.Info("update: versão nova montada", "mode", mode, "version", plan.Latest.String())

	if err := install(ctx, s.cfg.ExePath, data, plan.Latest); err != nil {
		if errors.Is(err, ErrBlocked) {
			return apperr.Conflict(`O Windows bloqueou a versão nova. Tente de novo mais tarde ou rode "scripts\instalar.ps1 -Release".`)
		}
		return apperr.Conflict(err.Error())
	}
	return nil
}
