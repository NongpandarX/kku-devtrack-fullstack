import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createDatabase } from './db/database.js';
import { ProjectRepository, TaskRepository, UserRepository } from './repositories/index.js';
import { AuthService, WorkspaceService } from './services/index.js';
import { AppError } from './utils/validation.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(res, statusCode, payload) {
  const data = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(data);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024 * 1024) {
      throw new AppError(413, 'Request body too large');
    }
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  const raw = Buffer.concat(chunks).toString('utf8');
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError(400, 'Malformed JSON payload');
  }
}

function serveStatic(res, publicDir, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const fullPath = path.resolve(publicDir, `.${safePath}`);
  if (!fullPath.startsWith(path.resolve(publicDir))) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    sendJson(res, 404, { error: 'Route not found' });
    return;
  }
  const ext = path.extname(fullPath);
  const content = fs.readFileSync(fullPath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  res.end(content);
}

export function createApp(options) {
  const db = createDatabase(options.dbPath);
  const userRepo = new UserRepository(db);
  const projectRepo = new ProjectRepository(db);
  const taskRepo = new TaskRepository(db);

  const authService = new AuthService(userRepo, {
    jwtSecret: options.jwtSecret,
    jwtExpiresInSeconds: options.jwtExpiresInSeconds,
  });
  const workspaceService = new WorkspaceService(projectRepo, taskRepo);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const { pathname, searchParams } = url;
      const method = req.method.toUpperCase();

      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { status: 'ok', service: 'kku-devtrack-fullstack' });
      }

      if (pathname === '/api/auth/register' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = authService.register(body);
        return sendJson(res, 201, result);
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = authService.login(body);
        return sendJson(res, 200, result);
      }

      if (pathname.startsWith('/api/')) {
        const user = authService.authenticate(req.headers.authorization);

        if (pathname === '/api/auth/me' && method === 'GET') {
          return sendJson(res, 200, { user });
        }

        if (pathname === '/api/analytics/summary' && method === 'GET') {
          return sendJson(res, 200, workspaceService.getAnalytics(user.id));
        }

        if (pathname === '/api/projects' && method === 'GET') {
          return sendJson(res, 200, { projects: workspaceService.listProjects(user.id) });
        }

        if (pathname === '/api/projects' && method === 'POST') {
          const body = await readJsonBody(req);
          const project = workspaceService.createProject(user.id, body);
          return sendJson(res, 201, { project });
        }

        const projectMatch = pathname.match(/^\/api\/projects\/(\d+)$/);
        if (projectMatch && method === 'DELETE') {
          const result = workspaceService.deleteProject(user.id, Number(projectMatch[1]));
          return sendJson(res, 200, result);
        }

        const projectTasksMatch = pathname.match(/^\/api\/projects\/(\d+)\/tasks$/);
        if (projectTasksMatch) {
          const projectId = Number(projectTasksMatch[1]);
          if (method === 'GET') {
            const filters = {
              status: searchParams.get('status') || undefined,
              priority: searchParams.get('priority') || undefined,
              search: searchParams.get('q') || undefined,
            };
            return sendJson(res, 200, {
              tasks: workspaceService.listTasks(user.id, projectId, filters),
            });
          }
          if (method === 'POST') {
            const body = await readJsonBody(req);
            const task = workspaceService.createTask(user.id, projectId, body);
            return sendJson(res, 201, { task });
          }
        }

        const taskMatch = pathname.match(/^\/api\/tasks\/(\d+)$/);
        if (taskMatch) {
          const taskId = Number(taskMatch[1]);
          if (method === 'PATCH') {
            const body = await readJsonBody(req);
            const task = workspaceService.updateTask(user.id, taskId, body);
            return sendJson(res, 200, { task });
          }
          if (method === 'DELETE') {
            return sendJson(res, 200, workspaceService.deleteTask(user.id, taskId));
          }
        }

        const commentsMatch = pathname.match(/^\/api\/tasks\/(\d+)\/comments$/);
        if (commentsMatch) {
          const taskId = Number(commentsMatch[1]);
          if (method === 'GET') {
            return sendJson(res, 200, {
              comments: workspaceService.listComments(user.id, taskId),
            });
          }
          if (method === 'POST') {
            const body = await readJsonBody(req);
            const comment = workspaceService.addComment(user.id, taskId, body.body);
            return sendJson(res, 201, { comment });
          }
        }

        return sendJson(res, 404, { error: 'API endpoint not found' });
      }

      if (options.publicDir) {
        return serveStatic(res, options.publicDir, pathname);
      }
      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      if (err instanceof AppError) {
        return sendJson(res, err.statusCode, { error: err.message, details: err.details });
      }
      return sendJson(res, 500, { error: 'Internal server error' });
    }
  });

  return { server, db, authService, workspaceService };
}
