/**
 * models/Task.model.js — Mongoose schema for a Task
 *
 * Prompt used: "You are a senior Node.js architect. Generate a Mongoose
 * Task schema with: title, description, status enum, priority enum,
 * dueDate, owner reference to User, soft-delete, and timestamps.
 * Add virtuals and instance methods. Explain every field choice."
 *
 * AI reasoning:
 *  - status uses enum to prevent invalid states at the DB layer.
 *  - priority enum lets the API sort/filter without parsing free-text.
 *  - owner ties every task to an authenticated user (authorisation guard).
 *  - deletedAt enables soft-delete so data is recoverable.
 *  - Indexes on (owner, status) and (owner, dueDate) cover the most
 *    common query patterns efficiently.
 */

'use strict';

const mongoose = require('mongoose');

const STATUSES = ['todo', 'in_progress', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [2, 'Title must be at least 2 characters'],
      maxlength: [120, 'Title must be at most 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description must be at most 1000 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: { values: STATUSES, message: `Status must be one of: ${STATUSES.join(', ')}` },
      default: 'todo',
    },
    priority: {
      type: String,
      enum: { values: PRIORITIES, message: `Priority must be one of: ${PRIORITIES.join(', ')}` },
      default: 'medium',
    },
    dueDate: {
      type: Date,
      default: null,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
      index: true,
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 10,
        message: 'Cannot have more than 10 tags',
      },
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt, updatedAt
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ─── Compound indexes ─────────────────────────────────────────────────────────
taskSchema.index({ owner: 1, status: 1 });
taskSchema.index({ owner: 1, dueDate: 1 });
taskSchema.index({ owner: 1, deletedAt: 1 });

// ─── Virtual: isOverdue ───────────────────────────────────────────────────────
taskSchema.virtual('isOverdue').get(function () {
  return this.dueDate && this.status !== 'done' && this.dueDate < new Date();
});

// ─── Instance method: soft delete ────────────────────────────────────────────
taskSchema.methods.softDelete = function () {
  this.deletedAt = new Date();
  return this.save();
};

// ─── Static: active query helper ─────────────────────────────────────────────
taskSchema.statics.findActive = function (filter = {}) {
  return this.find({ ...filter, deletedAt: null });
};

const Task = mongoose.model('Task', taskSchema);

module.exports = Task;
