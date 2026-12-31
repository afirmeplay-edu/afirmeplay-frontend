import { defineConfig, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import fs from 'fs';
import { gerarJogos } from './jogos/gerar.mjs';

// Monta as páginas dos jogos (pasta jogos/) antes do build e quando um arquivo delas muda.
const jogos = () => ({
  name: 'afirme-jogos',
  buildStart: gerarJogos,
  configureServer(server: ViteDevServer) {
    const pasta = path.resolve(__dirname, 'jogos');
    server.watcher.add(pasta);
    server.watcher.on('change', (arquivo) => {
      if (path.resolve(arquivo).startsWith(pasta + path.sep)) gerarJogos();
    });
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const apiUrl = process.env.VITE_API_BASE_URL || "https://demo-api.afirmeplay.com.br/";
  
  return {
    server: {
      host: "::",
      port: 8080,
      // Proxy para evitar CORS em desenvolvimento
      proxy: {
        "/api": {
          target: apiUrl,
          changeOrigin: true,
          secure: apiUrl.startsWith('https'),
          rewrite: (path) => path.replace(/^\/api/, ""),
          configure: (proxy, _options) => {
            proxy.on('error', (err, _req, _res) => {
              console.log('Proxy error:', err.message);
            });
            proxy.on('proxyReq', (proxyReq, req, _res) => {
              console.log(`[${req.method}] ${req.url} -> ${apiUrl}${req.url}`);
            });
            proxy.on('proxyRes', (proxyRes, req, _res) => {
              console.log(`[${proxyRes.statusCode}] ${req.url}`);
            });
          },
        },
      },
    },
    // ✅ CONFIGURAÇÃO OPCIONAL DE HTTPS PARA DESENVOLVIMENTO
    // Descomente as linhas abaixo se quiser HTTPS local
    // https: {
    //   key: fs.readFileSync('./certs/localhost-key.pem'),
    //   cert: fs.readFileSync('./certs/localhost.pem'),
    // },
    plugins: [
      jogos(),
      react(),
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    define: {
      // Definir variáveis de ambiente se não estiverem definidas
      __VITE_API_BASE_URL__: JSON.stringify(apiUrl),
      __VITE_DEBUG_MODE__: JSON.stringify(process.env.VITE_DEBUG_MODE || 'false'),
    },
    envPrefix: 'VITE_', // Prefixo para variáveis de ambiente
  };
});
