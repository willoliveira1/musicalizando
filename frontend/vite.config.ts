import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import wails from "@wailsio/runtime/plugins/vite";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const e2e = mode === "e2e";
  const host = {
    host: "127.0.0.1",
    port: Number(process.env.WAILS_VITE_PORT) || 9245,
    strictPort: true,
    // Só nos testes de interface: /api vai para o cmd/testserver.
    proxy: e2e ? { "/api": "http://127.0.0.1:4010" } : undefined,
  };

  return {
    server: host,
    // Os testes de interface rodam contra o app compilado (Etapa 32): um
    // arquivo só em vez de 148 módulos transformados sob demanda pelo Vite de
    // desenvolvimento, o que deixou a bateria 5 vezes mais rápida.
    preview: host,
    // Pasta própria: o frontend/dist é o que o Go embute no .exe.
    build: e2e ? { outDir: "dist-e2e" } : undefined,
    plugins: [react(), wails("./bindings")],
  };
});
