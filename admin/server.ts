import express from 'express';
import { createServer as createViteServer } from 'vite';
import apiApp from './api/index.js';

const PORT = Number(process.env.ADMIN_PORT || 4000);

async function start() {
  const server = express();
  server.disable('x-powered-by');

  // Mount Admin API routes
  server.use(apiApp);

  // Mount Vite dev server for the Admin React UI
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  server.use(vite.middlewares);

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`Chuse Admin Portal running locally at http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start Chuse Admin Portal:', err);
  process.exit(1);
});
