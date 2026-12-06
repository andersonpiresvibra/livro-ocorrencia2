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
} from './server/reportsApi';

interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv extends ServerEnv {
  ASSETS: AssetsFetcher;
}

function getRequestMeta(request: Request, url: URL): RequestMeta {
  const forwardedProto = (request.headers.get('x-forwarded-proto') || '').toLowerCase();
  const isHttps = url.protocol === 'https:' || forwardedProto.includes('https');
  return {
    cookieHeader: request.headers.get('cookie') || '',
    isHttps,
  };
}

function toWorkerResponse(result: ApiResult): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  if (result.setCookie) {
    headers.set('Set-Cookie', result.setCookie);
  }
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers,
  });
}

async function handleApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const meta = getRequestMeta(request, url);

  if (path === '/api/health' && method === 'GET') {
    return toWorkerResponse(handleHealth(env));
  }

  if (path === '/api/auth/me' && method === 'GET') {
    return toWorkerResponse(await handleAuthMe(env, meta));
  }

  if (path === '/api/auth/register' && method === 'POST') {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return toWorkerResponse({ status: 400, body: { error: 'Corpo JSON inválido.' } });
    }
    return toWorkerResponse(await handleRegister(env, meta, body));
  }

  if (path === '/api/auth/login' && method === 'POST') {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return toWorkerResponse({ status: 400, body: { error: 'Corpo JSON inválido.' } });
    }
    return toWorkerResponse(await handleLogin(env, meta, body));
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    return toWorkerResponse(await handleLogout(env, meta));
  }

  if (path === '/api/profile') {
    if (method === 'GET') {
      return toWorkerResponse(await handleGetProfile(env, meta));
    }

    if (method === 'PUT') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return toWorkerResponse({ status: 400, body: { error: 'Corpo JSON inválido.' } });
      }
      return toWorkerResponse(await handleSaveProfile(env, meta, body));
    }

    return toWorkerResponse({ status: 405, body: { error: 'Método não permitido.' } });
  }

  if (path === '/api/profile/avatar') {
    if (method === 'POST') {
      const contentType = request.headers.get('content-type') || '';
      const bytes = new Uint8Array(await request.arrayBuffer());
      return toWorkerResponse(
        await handleUploadAvatar(env, meta, contentType, bytes)
      );
    }

    return toWorkerResponse({ status: 405, body: { error: 'Método não permitido.' } });
  }

  if (path === '/api/reports') {
    if (method === 'GET') {
      return toWorkerResponse(await handleListReports(env, meta));
    }

    if (method === 'POST') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return toWorkerResponse({ status: 400, body: { error: 'Corpo JSON inválido.' } });
      }
      return toWorkerResponse(await handleCreateReport(env, meta, body));
    }

    return toWorkerResponse({ status: 405, body: { error: 'Método não permitido.' } });
  }

  const reportByIdMatch = path.match(/^\/api\/reports\/([^/]+)$/);
  if (reportByIdMatch) {
    const id = decodeURIComponent(reportByIdMatch[1]);

    if (method === 'PUT') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return toWorkerResponse({ status: 400, body: { error: 'Corpo JSON inválido.' } });
      }
      return toWorkerResponse(await handleUpdateReport(env, meta, id, body));
    }

    if (method === 'DELETE') {
      return toWorkerResponse(await handleDeleteReport(env, meta, id));
    }

    return toWorkerResponse({ status: 405, body: { error: 'Método não permitido.' } });
  }

  return toWorkerResponse({ status: 404, body: { error: 'Rota da API não encontrada.' } });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
