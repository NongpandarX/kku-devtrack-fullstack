import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { createApp } from '../src/app.js';

describe('KKU DevTrack REST API Integration Suite', () => {
  let server;
  let db;
  let baseUrl;
  let aliceToken;
  let bobToken;
  let projectId;
  let taskId;

  before(async () => {
    const instance = createApp({
      dbPath: ':memory:',
      jwtSecret: 'integration-test-secret',
      jwtExpiresInSeconds: 3600,
    });
    server = instance.server;
    db = instance.db;

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });

  async function req(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
    const body = await res.json();
    return { status: res.status, body };
  }

  test('GET /api/health returns service status', async () => {
    const res = await req('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  test('User registration, duplicate rejection, and login flow', async () => {
    const reg = await req('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Thananchai Pantharach',
        email: 'alice@kkumail.com',
        password: 'password123',
      }),
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.body.token);
    aliceToken = reg.body.token;

    const dup = await req('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Duplicate User',
        email: 'alice@kkumail.com',
        password: 'password123',
      }),
    });
    assert.equal(dup.status, 409);

    const regBob = await req('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Bob Student',
        email: 'bob@kkumail.com',
        password: 'password123',
      }),
    });
    bobToken = regBob.body.token;

    const login = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'alice@kkumail.com', password: 'password123' }),
    });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.email, 'alice@kkumail.com');
  });

  test('Project and Task CRUD, filtering, comments, and analytics', async () => {
    const auth = { Authorization: `Bearer ${aliceToken}` };

    const createProj = await req('/api/projects', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ name: 'Capstone Sprint', courseCode: 'CP353004' }),
    });
    assert.equal(createProj.status, 201);
    projectId = createProj.body.project.id;

    const createTask = await req(`/api/projects/${projectId}/tasks`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        title: 'Implement CI Workflow',
        priority: 'high',
        storyPoints: 5,
      }),
    });
    assert.equal(createTask.status, 201);
    taskId = createTask.body.task.id;

    const patchTask = await req(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: auth,
      body: JSON.stringify({ status: 'done' }),
    });
    assert.equal(patchTask.status, 200);
    assert.equal(patchTask.body.task.status, 'done');

    const comment = await req(`/api/tasks/${taskId}/comments`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ body: 'Verified green build on GitHub Actions.' }),
    });
    assert.equal(comment.status, 201);

    const analytics = await req('/api/analytics/summary', { headers: auth });
    assert.equal(analytics.status, 200);
    assert.equal(analytics.body.total_tasks, 1);
    assert.equal(analytics.body.completed_points, 5);
    assert.equal(analytics.body.completion_rate_pct, 100);

    const filteredMatch = await req(`/api/projects/${projectId}/tasks?priority=high&q=workflow`, { headers: auth });
    assert.equal(filteredMatch.status, 200);
    assert.equal(filteredMatch.body.tasks.length, 1);

    const filteredEmpty = await req(`/api/projects/${projectId}/tasks?priority=low`, { headers: auth });
    assert.equal(filteredEmpty.status, 200);
    assert.equal(filteredEmpty.body.tasks.length, 0);
  });

  test('Enforces ownership authorization (RBAC isolation between users)', async () => {
    const bobAuth = { Authorization: `Bearer ${bobToken}` };
    const forbidden = await req(`/api/projects/${projectId}/tasks`, { headers: bobAuth });
    assert.equal(forbidden.status, 403);
  });
});
