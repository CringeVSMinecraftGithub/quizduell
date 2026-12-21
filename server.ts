import express from 'express';
import http from 'node:http';
import apiHandler from './server-api/index.ts';

const PORT = Number(process.env.PORT ?? 3000);

async function startDevServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  // Forward all /api/* requests directly to the Vercel Serverless handler
  app.all('/api/*', (req, res) => {
    void apiHandler(req, res);
  });

  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  const server = http.createServer(app);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Quizduell local dev server running on http://0.0.0.0:${PORT}`);
  });
}

startDevServer().catch((err) => {
  console.error('Failed to start dev server:', err);
  process.exit(1);
});
