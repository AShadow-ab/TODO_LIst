/**
 * controllers/task.controller.js — CRUD for Tasks
 *
 * Prompt used: "You are a senior Node.js architect. Generate RESTful
 * controller functions for a Task resource: list (with pagination,
 * filtering, sorting), getOne, create, update (partial PATCH), softDelete,
 * and restore. Use async/await with try/catch. Validate ownership on every
 * write. Explain each decision."
 *
 * AI reasoning:
 *  - Pagination prevents unbounded result sets (DoS via large queries).
 *  - Ownership check (owner: req.user._id) prevents IDOR vulnerabilities.
 *  - Soft-delete keeps data recoverable and maintains referential integrity.
 *  - PATCH (partial update) is preferred over PUT to avoid accidentally
 *    wiping fields the client didn't intend to change.
 */

'use strict';

const Task = require('../models/Task.model');
const { AppError } = require('../middleware/error.middleware');

// ─── List tasks (GET /tasks) ──────────────────────────────────────────────────
exports.listTasks = async (req, res, next) => {
  try {
    const { status, priority, tag, sortBy = 'createdAt', order = 'desc', page = 1, limit = 20 } = req.query;

    const filter = { owner: req.user._id, deletedAt: null };
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (tag) filter.tags = tag;

    const skip = (Number(page) - 1) * Number(limit);
    const sortOrder = order === 'asc' ? 1 : -1;
    const allowedSortFields = ['createdAt', 'updatedAt', 'dueDate', 'priority', 'title'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';

    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .sort({ [sortField]: sortOrder })
        .skip(skip)
        .limit(Number(limit))
        .lean({ virtuals: true }),
      Task.countDocuments(filter),
    ]);

    res.json({
      status: 'success',
      data: tasks,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── Get single task (GET /tasks/:id) ────────────────────────────────────────
exports.getTask = async (req, res, next) => {
  try {
    const task = await Task.findOne({ _id: req.params.id, owner: req.user._id, deletedAt: null });
    if (!task) return next(new AppError('Task not found', 404));
    res.json({ status: 'success', data: task });
  } catch (err) {
    next(err);
  }
};

// ─── Create task (POST /tasks) ────────────────────────────────────────────────
exports.createTask = async (req, res, next) => {
  try {
    const { title, description, status, priority, dueDate, tags } = req.body;
    const task = await Task.create({
      title,
      description,
      status,
      priority,
      dueDate,
      tags,
      owner: req.user._id,
    });
    res.status(201).json({ status: 'success', data: task });
  } catch (err) {
    next(err);
  }
};

// ─── Update task (PATCH /tasks/:id) ──────────────────────────────────────────
exports.updateTask = async (req, res, next) => {
  try {
    const allowedUpdates = ['title', 'description', 'status', 'priority', 'dueDate', 'tags'];
    const updates = {};
    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    if (Object.keys(updates).length === 0) {
      return next(new AppError('No valid fields provided for update', 400));
    }

    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id, deletedAt: null },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!task) return next(new AppError('Task not found', 404));
    res.json({ status: 'success', data: task });
  } catch (err) {
    next(err);
  }
};

// ─── Soft-delete task (DELETE /tasks/:id) ────────────────────────────────────
exports.deleteTask = async (req, res, next) => {
  try {
    const task = await Task.findOne({ _id: req.params.id, owner: req.user._id, deletedAt: null });
    if (!task) return next(new AppError('Task not found', 404));
    await task.softDelete();
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

// ─── Restore soft-deleted task (PATCH /tasks/:id/restore) ────────────────────
exports.restoreTask = async (req, res, next) => {
  try {
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id, deletedAt: { $ne: null } },
      { $set: { deletedAt: null } },
      { new: true }
    );
    if (!task) return next(new AppError('Deleted task not found', 404));
    res.json({ status: 'success', data: task });
  } catch (err) {
    next(err);
  }
};
