/**
 * middleware/validate.middleware.js — Request validation
 *
 * Prompt used: "You are a senior Node.js architect. Using express-validator,
 * generate reusable validation chains for task create/update and auth
 * register/login. Return a 422 with structured field errors on failure."
 */

'use strict';

const { body, validationResult } = require('express-validator');

const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      status: 'error',
      message: 'Validation failed',
      errors: errors.array().map(({ path, msg }) => ({ field: path, message: msg })),
    });
  }
  next();
};

// ─── Auth validators ──────────────────────────────────────────────────────────
exports.validateRegister = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ min: 2, max: 80 }),
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/[A-Z]/).withMessage('Password must contain an uppercase letter')
    .matches(/[0-9]/).withMessage('Password must contain a digit'),
  handleValidation,
];

exports.validateLogin = [
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
  handleValidation,
];

// ─── Task validators ──────────────────────────────────────────────────────────
exports.validateCreateTask = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ min: 2, max: 120 }),
  body('description').optional().trim().isLength({ max: 1000 }),
  body('status').optional().isIn(['todo', 'in_progress', 'done']).withMessage('Invalid status'),
  body('priority').optional().isIn(['low', 'medium', 'high']).withMessage('Invalid priority'),
  body('dueDate').optional({ nullable: true }).isISO8601().withMessage('Invalid date format'),
  body('tags').optional().isArray({ max: 10 }).withMessage('Tags must be an array of up to 10'),
  body('tags.*').optional().isString().trim().notEmpty(),
  handleValidation,
];

exports.validateUpdateTask = [
  body('title').optional().trim().isLength({ min: 2, max: 120 }),
  body('description').optional().trim().isLength({ max: 1000 }),
  body('status').optional().isIn(['todo', 'in_progress', 'done']),
  body('priority').optional().isIn(['low', 'medium', 'high']),
  body('dueDate').optional({ nullable: true }).isISO8601(),
  body('tags').optional().isArray({ max: 10 }),
  body('tags.*').optional().isString().trim().notEmpty(),
  handleValidation,
];
