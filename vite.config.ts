import 'dotenv/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { handleBuildPcRequest } from './server/aiHandlers.ts';

function apiMiddlewarePlugin(): Plugin {
  return {
    name: 'techpos-api-middleware',
    configureServer(server) {
      server.middlewares.use('/api/health', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true }));
      });

      server.middlewares.use('/api/ai/build-pc', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        let body = '';
        req.on('data', (chunk) => {
          body += chunk.toString();
        });
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          try {
            const parsed = JSON.parse(body || '{}');
            const result = await handleBuildPcRequest(parsed);
            res.statusCode = 200;
            res.end(JSON.stringify(result));
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
            if (msg === 'MISSING_GEMINI_API_KEY') {
              res.statusCode = 503;
              res.end(
                JSON.stringify({
                  error:
                    'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra trong mục Settings > Secrets.',
                })
              );
              return;
            }
            if (msg === 'EMPTY_INVENTORY') {
              res.statusCode = 400;
              res.end(
                JSON.stringify({
                  error: 'Kho hàng hiện chưa có sản phẩm nào còn tồn kho (> 0) để AI đề xuất cấu hình.',
                })
              );
              return;
            }
            console.error('AI Build PC dev error:', err);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: `Không thể tạo cấu hình AI lúc này: ${msg}` }));
          }
        });
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      apiMiddlewarePlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['assets/aistudio/logo_7d230f22.png'],
        manifest: {
          id: '/',
          name: 'Smart BH POS - Quản lý PC & Laptop',
          short_name: 'Smart BH POS',
          description:
            'Phần mềm quản lý bán hàng chuyên sâu PC & Laptop của Smart Bàu Hàm, tích hợp AI Build PC, phân quyền nhân viên và đồng bộ Google Sheets.',
          theme_color: '#168bc7',
          background_color: '#ffffff',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/assets/aistudio/logo_7d230f22.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/assets/aistudio/logo_7d230f22.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'recharts'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
