/**
 * tests/unit/task.model.test.js
 *
 * Prompt used: "You are a senior QA engineer. Generate Jest unit tests for
 * the Task Mongoose model. Cover: required field validation, enum validation,
 * isOverdue virtual, softDelete method, and findActive static. Use
 * mongodb-memory-server for an isolated DB."
 */

'use strict';

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Task = require('../../src/models/Task.model');
const User = require('../../src/models/User.model');

let mongod;
let owner;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  owner = await User.create({ name: 'Test User', email: 'u@test.com', password: 'Password1' });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

afterEach(async () => {
  await Task.deleteMany({});
});

describe('Task model — validation', () => {
  it('saves a valid task', async () => {
    const task = await Task.create({ title: 'Buy milk', owner: owner._id });
    expect(task._id).toBeDefined();
    expect(task.status).toBe('todo');
    expect(task.priority).toBe('medium');
  });

  it('throws if title is missing', async () => {
    await expect(Task.create({ owner: owner._id })).rejects.toThrow(/Title is required/);
  });

  it('throws if title is too short', async () => {
    await expect(Task.create({ title: 'A', owner: owner._id })).rejects.toThrow(/at least 2/);
  });

  it('throws on invalid status', async () => {
    await expect(Task.create({ title: 'Task', owner: owner._id, status: 'wip' }))
      .rejects.toThrow(/Status must be one of/);
  });

  it('throws on invalid priority', async () => {
    await expect(Task.create({ title: 'Task', owner: owner._id, priority: 'urgent' }))
      .rejects.toThrow(/Priority must be one of/);
  });

  it('throws on more than 10 tags', async () => {
    const tags = Array.from({ length: 11 }, (_, i) => `tag${i}`);
    await expect(Task.create({ title: 'Task', owner: owner._id, tags }))
      .rejects.toThrow(/10 tags/);
  });
});

describe('Task model — isOverdue virtual', () => {
  it('returns true for a past dueDate on an unfinished task', async () => {
    const past = new Date(Date.now() - 86400000);
    const task = await Task.create({ title: 'Overdue', owner: owner._id, dueDate: past });
    expect(task.isOverdue).toBe(true);
  });

  it('returns false when status is done', async () => {
    const past = new Date(Date.now() - 86400000);
    const task = await Task.create({ title: 'Done', owner: owner._id, dueDate: past, status: 'done' });
    expect(task.isOverdue).toBe(false);
  });

  it('returns false for a future dueDate', async () => {
    const future = new Date(Date.now() + 86400000);
    const task = await Task.create({ title: 'Future', owner: owner._id, dueDate: future });
    expect(task.isOverdue).toBe(false);
  });
});

describe('Task model — softDelete', () => {
  it('sets deletedAt to a date', async () => {
    const task = await Task.create({ title: 'To delete', owner: owner._id });
    expect(task.deletedAt).toBeNull();
    await task.softDelete();
    expect(task.deletedAt).toBeInstanceOf(Date);
  });
});

describe('Task model — findActive static', () => {
  it('excludes soft-deleted tasks', async () => {
    const t1 = await Task.create({ title: 'Active', owner: owner._id });
    const t2 = await Task.create({ title: 'Deleted', owner: owner._id });
    await t2.softDelete();

    const active = await Task.findActive({ owner: owner._id });
    expect(active).toHaveLength(1);
    expect(active[0]._id.toString()).toBe(t1._id.toString());
  });
});
