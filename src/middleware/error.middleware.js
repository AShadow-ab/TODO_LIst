/**
 * middleware/error.middleware.js — Centralized error handling
 *
 * Prompt used: "You are a senior Node.js architect. Generate a centralized
 * error-handling middleware that: distinguishes operational vs programmer
 * errors, never leaks stack traces in production, handles Mongoose
 * ValidationError / CastError / duplicate key, and returns consistent
 * JSON error envelopes."
 */

'use strict';

class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

// ─── Transform specific Mongoose/JWT errors into AppErrors ───────────────────
const normalizeError = (err) => {
  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    return new AppError(`Invalid ${err.path}: ${err.value}`, 400);
  }
  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return new AppError(`Duplicate value for ${field}`, 409);
  }
  // Mongoose validation
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return new AppError(messages.join('. '), 422);
  }
  return err;
};

// ─── 404 handler ─────────────────────────────────────────────────────────────
const notFound = (req, res, next) => {
  next(new AppError(`Cannot ${req.method} ${req.originalUrl}`, 404));
};

// ─── Global error handler ─────────────────────────────────────────────────────
const errorHandler = (err, _req, res, _next) => {
  const normalized = normalizeError(err);
  const isProd = process.env.NODE_ENV === 'production';

  const statusCode = normalized.statusCode || 500;
  const message = normalized.isOperational
    ? normalized.message
    : isProd
    ? 'Something went wrong'
    : normalized.message;

  const body = { status: 'error', message };
  if (!isProd && !normalized.isOperational) {
    body.stack = normalized.stack;
  }

  res.status(statusCode).json(body);
};

module.exports = { AppError, notFound, errorHandler };
