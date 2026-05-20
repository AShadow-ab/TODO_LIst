/**
 * tests/integration/task.api.test.js
 *
 * Prompt used: "You are a senior QA engineer. Generate Jest + Supertest
 * integration tests for every Task API endpoint. Cover: auth guard,
 * CRUD happy paths, validation errors, ownership isolation (user A
 * cannot access user B's tasks), pagination, and soft-delete/restore."
 */

'use strict';

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Set env vars before requiring app
process.env.JWT_SECRET = 'test-secret-access';
process.env.JWT_REFRESH_SECRET = 'test-secret-refresh';
process.env.NODE_ENV = 'test';

const app = require('../../src/app');
const User = require('../../src/models/User.model');
const Task = require('../../src/models/Task.model');

let mongod;
let tokenA, tokenB, userA, userB;

const authHeader = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();

  const { connectDB } = require('../../src/config/db');
  // connectDB is called by startServer; for tests we connect directly
  await mongoose.connect(mongod.getUri());

  // Create two test users and get their access tokens
  const regA = await request(app).post('/api/v1/auth/register').send({
    name: 'Alice', email: 'alice@test.com', password: 'Password1',
  });
  tokenA = regA.body.accessToken;
  userA = regA.body.data;

  const regB = await request(app).post('/api/v1/auth/register').send({
    name: 'Bob', email: 'bob@test.com', password: 'Password1',
  });
  tokenB = regB.body.accessToken;
  userB = regB.body.data;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

afterEach(async () => {
  await Task.deleteMany({});
});

// ─── Auth guard ───────────────────────────────────────────────────────────────
describe('Auth guard', () => {
  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/v1/tasks');
    expect(res.status).toBe(401);
  });

  it('returns 401 with malformed token', async () => {
    const res = await request(app).get('/api/v1/tasks').set('Authorization', 'Bearer bad.token');
    expect(res.status).toBe(401);
  });
});

// ─── POST /tasks ──────────────────────────────────────────────────────────────
describe('POST /api/v1/tasks', () => {
  it('creates a task', async () => {
    const res = await request(app)
      .post('/api/v1/tasks')
      .set(authHeader(tokenA))
      .send({ title: 'Write tests', priority: 'high' });

    expect(res.status).toBe(201);
    expect(res.body.data.title).toBe('Write tests');
    expect(res.body.data.priority).toBe('high');
  });

  it('returns 422 if title is missing', async () => {
    const res = await request(app)
      .post('/api/v1/tasks')
      .set(authHeader(tokenA))
      .send({ priority: 'low' });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('title');
  });

  it('returns 422 for invalid status', async () => {
    const res = await request(app)
      .post('/api/v1/tasks')
      .set(authHeader(tokenA))
      .send({ title: 'Task', status: 'invalid' });
    expect(res.status).toBe(422);
  });
});

// ─── GET /tasks ───────────────────────────────────────────────────────────────
describe('GET /api/v1/tasks', () => {
  it('returns only the authenticated user\'s tasks', async () => {
    await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: 'Alice task' });
    await request(app).post('/api/v1/tasks').set(authHeader(tokenB)).send({ title: 'Bob task' });

    const res = await request(app).get('/api/v1/tasks').set(authHeader(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].title).toBe('Alice task');
  });

  it('supports filtering by status', async () => {
    await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: 'Todo task', status: 'todo' });
    await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: 'Done task', status: 'done' });

    const res = await request(app).get('/api/v1/tasks?status=done').set(authHeader(tokenA));
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].status).toBe('done');
  });

  it('paginates results', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: `Task ${i}` });
    }
    const res = await request(app).get('/api/v1/tasks?limit=2&page=1').set(authHeader(tokenA));
    expect(res.body.data).toHaveLength(2);
    expect(res.body.pagination.total).toBe(5);
    expect(res.body.pagination.pages).toBe(3);
  });
});

// ─── GET /tasks/:id ───────────────────────────────────────────────────────────
describe('GET /api/v1/tasks/:id', () => {
  it('returns a task by id', async () => {
    const create = await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: 'Get me' });
    const id = create.body.data._id;
    const res = await request(app).get(`/api/v1/tasks/${id}`).set(authHeader(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.data._id).toBe(id);
  });

  it('prevents user B from accessing user A\'s task (IDOR)', async () => {
    const create = await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: 'Private' });
    const id = create.body.data._id;
    const res = await request(app).get(`/api/v1/tasks/${id}`).set(authHeader(tokenB));
    expect(res.status).toBe(404);
  });
});

// ─── PATCH /tasks/:id ─────────────────────────────────────────────────────────
describe('PATCH /api/v1/tasks/:id', () => {
  it('partially updates a task', async () => {
    const create = await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: 'Old title' });
    const id = create.body.data._id;
    const res = await request(app)
      .patch(`/api/v1/tasks/${id}`)
      .set(authHeader(tokenA))
      .send({ status: 'done' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('done');
    expect(res.body.data.title).toBe('Old title'); // unchanged
  });

  it('returns 400 if no valid fields provided', async () => {
    const create = await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: 'Task' });
    const id = create.body.data._id;
    const res = await request(app).patch(`/api/v1/tasks/${id}`).set(authHeader(tokenA)).send({ unknown: 'field' });
    expect(res.status).toBe(400);
  });
});

// ─── DELETE + restore ─────────────────────────────────────────────────────────
describe('DELETE /api/v1/tasks/:id and restore', () => {
  it('soft-deletes a task (returns 204 and hides from list)', async () => {
    const create = await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: 'Delete me' });
    const id = create.body.data._id;

    const del = await request(app).delete(`/api/v1/tasks/${id}`).set(authHeader(tokenA));
    expect(del.status).toBe(204);

    const list = await request(app).get('/api/v1/tasks').set(authHeader(tokenA));
    expect(list.body.data).toHaveLength(0);
  });

  it('restores a soft-deleted task', async () => {
    const create = await request(app).post('/api/v1/tasks').set(authHeader(tokenA)).send({ title: 'Restore me' });
    const id = create.body.data._id;
    await request(app).delete(`/api/v1/tasks/${id}`).set(authHeader(tokenA));

    const restore = await request(app).patch(`/api/v1/tasks/${id}/restore`).set(authHeader(tokenA));
    expect(restore.status).toBe(200);

    const list = await request(app).get('/api/v1/tasks').set(authHeader(tokenA));
    expect(list.body.data).toHaveLength(1);
  });
});
