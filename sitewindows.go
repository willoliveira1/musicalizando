package main

import (
	"log/slog"
	"sync"
	"time"
	"unsafe"

	"agrega-musicas/internal/desktop"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"github.com/wailsapp/wails/v3/pkg/w32"
)

// siteWindows cuida das janelas nativas dos sites que proíbem ser embutidos
// (Ultimate Guitar, Songsterr e outros). Cada uma é uma janela sem bordas que
// tem a janela principal como dona: fica colada na área da aba, acompanha o
// app ao mover, redimensionar e minimizar, e não ganha botão na barra de
// tarefas. Provado na Etapa 14.
type siteWindows struct {
	app  *application.App
	main *application.WebviewWindow

	mu      sync.Mutex
	windows map[string]*application.WebviewWindow
	area    desktop.SiteArea
	visible string
}

// Enquanto o usuário arrasta a borda da janela, o Windows entra num laço em
// que a página do app para e os eventos de redimensionar chegam tarde. Este
// vigia confere a posição direto no sistema operacional e corrige.
const watchInterval = 150 * time.Millisecond

func newSiteWindows(app *application.App, main *application.WebviewWindow) *siteWindows {
	s := &siteWindows{app: app, main: main, windows: map[string]*application.WebviewWindow{}}

	// O app andou ou mudou de tamanho: a janela do site vai junto.
	reposition := func(*application.WindowEvent) { s.repositionVisible() }
	main.OnWindowEvent(events.Windows.WindowDidMove, reposition)
	main.OnWindowEvent(events.Windows.WindowDidResize, reposition)

	go s.watch()

	return s
}

// Sync leva as janelas existentes para o estado que a tela pediu.
func (s *siteWindows) Sync(state desktop.SiteWindowState) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.area = state.Area
	s.visible = state.Visible

	wanted := map[string]string{}
	for _, window := range state.Loaded {
		wanted[window.ID] = window.URL
	}

	// Fecha as que não são mais necessárias.
	for id, window := range s.windows {
		if _, keep := wanted[id]; !keep {
			slog.Info("site_window.close", "url", id)
			application.InvokeSync(window.Close)
			delete(s.windows, id)
		}
	}

	for id, url := range wanted {
		if _, exists := s.windows[id]; !exists {
			s.windows[id] = s.create(id, url)
		}
		s.apply(id, s.windows[id])
	}

	return nil
}

func (s *siteWindows) create(id, url string) *application.WebviewWindow {
	slog.Info("site_window.open", "url", id)
	window := s.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:     "Agrega Músicas — site",
		URL:       url,
		Frameless: true,
		Hidden:    true,
		Windows:   application.WindowsWindow{DisableFramelessWindowDecorations: true},
	})

	// A janela principal vira dona: a colada fica por cima dela, anda junto e
	// some quando o app é minimizado.
	application.InvokeSync(func() {
		parent := w32.HWND(unsafe.Pointer(s.main.NativeWindow()))
		child := w32.HWND(unsafe.Pointer(window.NativeWindow()))
		w32.SetWindowLongPtr(child, w32.GWLP_HWNDPARENT, uintptr(parent))
	})
	return window
}

// apply mostra ou esconde a janela e a coloca na área da aba.
func (s *siteWindows) apply(id string, window *application.WebviewWindow) {
	show := id == s.visible
	application.InvokeSync(func() {
		if !show {
			if window.IsVisible() {
				slog.Info("site_window.hide", "url", id)
				window.Hide()
			}
			return
		}
		s.place(window)
		if !window.IsVisible() {
			slog.Info("site_window.show", "url", id)
			window.Show()
		}
	})
}

// watch mantém a janela visível encaixada na área da aba, mesmo quando os
// eventos da janela principal não chegam.
func (s *siteWindows) watch() {
	for range time.Tick(watchInterval) {
		s.repositionVisible()
	}
}

// place converte a área da aba (pixels CSS, relativos ao conteúdo da janela)
// em coordenadas de tela.
func (s *siteWindows) place(window *application.WebviewWindow) {
	originX, originY := w32.ClientToScreen(w32.HWND(unsafe.Pointer(s.main.NativeWindow())), 0, 0)

	scale := s.area.Scale
	if scale <= 0 {
		scale = 1
	}
	px := func(value float64) int { return int(value*scale + 0.5) }

	x, y := originX+px(s.area.X), originY+px(s.area.Y)
	width, height := px(s.area.Width), px(s.area.Height)

	// Só mexe quando está fora do lugar: mover a janela a cada verificação
	// faria o site piscar.
	if currentX, currentY := window.Position(); currentX != x || currentY != y {
		window.SetPosition(x, y)
	}
	if currentW, currentH := window.Size(); currentW != width || currentH != height {
		window.SetSize(width, height)
	}
}

func (s *siteWindows) repositionVisible() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if window, ok := s.windows[s.visible]; ok && s.visible != "" {
		application.InvokeSync(func() {
			if window.IsVisible() {
				s.place(window)
			}
		})
	}
}

// closeAll é chamado ao encerrar o app.
func (s *siteWindows) closeAll() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id, window := range s.windows {
		application.InvokeSync(window.Close)
		delete(s.windows, id)
	}
}
