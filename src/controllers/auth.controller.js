/**
 * controllers/auth.controller.js — JWT authentication
 *
 * Prompt used: "You are a senior Node.js security architect. Generate
 * register, login, refreshToken, and logout controllers using short-lived
 * JWTs (access) and long-lived refresh tokens stored in httpOnly cookies.
 * Explain the security model."
 *
 * Security model:
 *  - Access token: 15 min, sent in Authorization header.
 *  - Refresh token: 7 days, stored in httpOnly+Secure cookie (XSS-safe).
 *  - Refresh tokens are stored (hashed) in the DB so they can be revoked.
 *  - Logout invalidates the specific refresh token (not all sessions).
 */

'use strict';

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User.model');
const { AppError } = require('../middleware/error.middleware');

const signAccess = (id) =>
  jwt.sign({ sub: id }, process.env.JWT_SECRET, { expiresIn: '15m' });

const signRefresh = (id) =>
  jwt.sign({ sub: id }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

// ─── Register ─────────────────────────────────────────────────────────────────
exports.register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return next(new AppError('name, email, and password are required', 400));
    }

    const existing = await User.findOne({ email });
    if (existing) return next(new AppError('Email already in use', 409));

    const user = await User.create({ name, email, password });
    const accessToken = signAccess(user._id);
    const refreshToken = signRefresh(user._id);

    await User.findByIdAndUpdate(user._id, {
      $push: { refreshTokens: hashToken(refreshToken) },
    });

    res.cookie('refreshToken', refreshToken, COOKIE_OPTS);
    res.status(201).json({ status: 'success', accessToken, data: user });
  } catch (err) {
    next(err);
  }
};

// ─── Login ────────────────────────────────────────────────────────────────────
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return next(new AppError('Email and password are required', 400));
    }

    const user = await User.findOne({ email, isActive: true }).select('+password +refreshTokens');
    if (!user || !(await user.comparePassword(password))) {
      return next(new AppError('Invalid credentials', 401));
    }

    const accessToken = signAccess(user._id);
    const refreshToken = signRefresh(user._id);

    user.refreshTokens.push(hashToken(refreshToken));
    await user.save();

    res.cookie('refreshToken', refreshToken, COOKIE_OPTS);
    res.json({ status: 'success', accessToken, data: user });
  } catch (err) {
    next(err);
  }
};

// ─── Refresh access token ─────────────────────────────────────────────────────
exports.refreshToken = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken;
    if (!token) return next(new AppError('Refresh token missing', 401));

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    } catch {
      return next(new AppError('Invalid or expired refresh token', 401));
    }

    const hashed = hashToken(token);
    const user = await User.findOne({ _id: payload.sub, refreshTokens: hashed, isActive: true })
      .select('+refreshTokens');
    if (!user) return next(new AppError('Refresh token revoked', 401));

    // Rotate refresh token
    user.refreshTokens = user.refreshTokens.filter((t) => t !== hashed);
    const newRefresh = signRefresh(user._id);
    user.refreshTokens.push(hashToken(newRefresh));
    await user.save();

    const accessToken = signAccess(user._id);
    res.cookie('refreshToken', newRefresh, COOKIE_OPTS);
    res.json({ status: 'success', accessToken });
  } catch (err) {
    next(err);
  }
};

// ─── Logout ───────────────────────────────────────────────────────────────────
exports.logout = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken;
    if (token) {
      const hashed = hashToken(token);
      await User.findByIdAndUpdate(req.user._id, {
        $pull: { refreshTokens: hashed },
      });
    }
    res.clearCookie('refreshToken', COOKIE_OPTS);
    res.json({ status: 'success', message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
};

// ─── Get current user ─────────────────────────────────────────────────────────
exports.me = (req, res) => {
  res.json({ status: 'success', data: req.user });
};
