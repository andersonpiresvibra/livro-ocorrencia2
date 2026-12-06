import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  handleAuthMe,
  handleCreateReport,
  handleDeleteReport,
  handleGetProfile,
  handleHealth,
  handleListReports,
  handleLogin,
  handleLogout,
  handleRegister,
  handleSaveProfile,
  handleUpdateReport,
  handleUploadAvatar,
  type ApiResult,
  type RequestMeta,
  type ServerEnv,
} from './src/server/reportsApi.ts';

function getProcessEnv(): ServerEnv {
  return {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

function getRequestMeta(req: Request): RequestMeta {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = req.secure || forwardedProto.includes('https');
  return {
    cookieHeader: String(req.headers.cookie || ''),
    isHttps,
  };
}

function sendApiResult(res: Response, result: ApiResult): void {
  if (result.setCookie) {
    res.setHeader('Set-Cookie', result.setCookie);
  }
  res.status(result.status).json(result.body);
}

async function startServer() {
  const app = express();

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.post(
    '/api/profile/avatar',
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp'],
      limit: '2mb',
    }),
    async (req: Request, res: Response) => {
      const bytes = Buffer.isBuffer(req.body)
        ? new Uint8Array(req.body)
        : new Uint8Array(0);
      const result = await handleUploadAvatar(
        getProcessEnv(),
        getRequestMeta(req),
        String(req.headers['content-type'] || ''),
        bytes
      );
      sendApiResult(res, result);
    }
  );

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    sendApiResult(res, handleHealth(getProcessEnv()));
  });

  app.get('/api/auth/me', async (req: Request, res: Response) => {
    sendApiResult(res, await handleAuthMe(getProcessEnv(), getRequestMeta(req)));
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    sendApiResult(
      res,
      await handleRegister(getProcessEnv(), getRequestMeta(req), req.body)
    );
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    sendApiResult(
      res,
      await handleLogin(getProcessEnv(), getRequestMeta(req), req.body)
    );
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    sendApiResult(res, await handleLogout(getProcessEnv(), getRequestMeta(req)));
  });

  app.get('/api/reports', async (req: Request, res: Response) => {
    sendApiResult(res, await handleListReports(getProcessEnv(), getRequestMeta(req)));
  });

  app.post('/api/reports', async (req: Request, res: Response) => {
    sendApiResult(
      res,
      await handleCreateReport(getProcessEnv(), getRequestMeta(req), req.body)
    );
  });

  app.put('/api/reports/:id', async (req: Request, res: Response) => {
    sendApiResult(
      res,
      await handleUpdateReport(
        getProcessEnv(),
        getRequestMeta(req),
        String(req.params.id || ''),
        req.body
      )
    );
  });

  app.delete('/api/reports/:id', async (req: Request, res: Response) => {
    sendApiResult(
      res,
      await handleDeleteReport(
        getProcessEnv(),
        getRequestMeta(req),
        String(req.params.id || '')
      )
    );
  });

  app.get('/api/profile', async (req: Request, res: Response) => {
    sendApiResult(res, await handleGetProfile(getProcessEnv(), getRequestMeta(req)));
  });

  app.put('/api/profile', async (req: Request, res: Response) => {
    sendApiResult(
      res,
      await handleSaveProfile(getProcessEnv(), getRequestMeta(req), req.body)
    );
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Rota da API não encontrada.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
