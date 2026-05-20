/**
 * config/db.js — MongoDB connection via Mongoose
 *
 * Prompt used: "You are a senior Node.js architect. Write a robust
 * Mongoose connection module with retry logic, connection-event logging,
 * and safe URI masking for logs. Explain before coding."
 */
require('dotenv').config();
'use strict';

const mongoose = require('mongoose');

const maskUri = (uri) => uri.replace(/:\/\/([^:]+):([^@]+)@/, '://<user>:<pass>@');

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI environment variable is not set');

  mongoose.connection.on('connected', () =>
    console.log(`✅  MongoDB connected: ${maskUri(uri)}`));
  mongoose.connection.on('error', (err) =>
    console.error('❌  MongoDB error:', err.message));
  mongoose.connection.on('disconnected', () =>
    console.warn('⚠️   MongoDB disconnected'));

  await mongoose.connect(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });
};

module.exports = connectDB;
