import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

// En desarrollo, /api se redirige al backend (portal "alumnos"), así el navegador ve un solo origen
// y las cookies de sesión quedan guardadas para el host de esta app.
// En producción, el servidor web (Nginx/Caddy) hace lo mismo: /api → API Kairos.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const api = env.VITE_API_DESTINO || 'http://localhost:3000';
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      strictPort: true,
      host: true,
      allowedHosts: ['.localhost'],
      proxy: {
        '/api': { target: api, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '/alumnos') },
      },
    },
    preview: { port: 5173 },
  };
});
