import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleBuildPcRequest } from './server/aiHandlers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '5mb' }));

app.post('/api/ai/build-pc', async (req, res) => {
  try {
    const result = await handleBuildPcRequest(req.body);
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lỗi không xác định';
    if (message === 'MISSING_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra trong mục Settings > Secrets.',
      });
      return;
    }
    if (message === 'EMPTY_INVENTORY') {
      res.status(400).json({
        error: 'Kho hàng hiện chưa có sản phẩm nào còn tồn kho (> 0) để AI đề xuất cấu hình.',
      });
      return;
    }
    console.error('AI Build PC error:', err);
    res.status(500).json({
      error: `Không thể tạo cấu hình AI lúc này: ${message}`,
    });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));

app.get(/.*/, (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`TechPOS PC server listening on port ${PORT}`);
});
