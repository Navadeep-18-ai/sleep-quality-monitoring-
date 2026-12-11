const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const User = require('../models/User');
const { JWT_SECRET } = require('../middleware/auth');

// In-memory user store when MongoDB is not connected
const memoryUsers = [];

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function signToken(user) {
  return jwt.sign(
    { id: String(user._id || user.id), email: user.email, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

exports.register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });
    }

    const { name, email, password } = req.body;
    const normalizedEmail = String(email).toLowerCase().trim();
    const passwordHash = await bcrypt.hash(password, 10);

    if (isDbConnected()) {
      const existing = await User.findOne({ email: normalizedEmail });
      if (existing) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      const user = await User.create({ name: name.trim(), email: normalizedEmail, passwordHash });
      const token = signToken(user);
      return res.status(201).json({
        token,
        user: { id: String(user._id), name: user.name, email: user.email }
      });
    }

    const existing = memoryUsers.find(u => u.email === normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    const newUser = {
      id: `mem_user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      createdAt: new Date().toISOString()
    };
    memoryUsers.push(newUser);
    const token = signToken(newUser);
    return res.status(201).json({
      token,
      user: { id: newUser.id, name: newUser.name, email: newUser.email }
    });
  } catch (err) {
    return next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });
    }

    const { email, password } = req.body;
    const normalizedEmail = String(email).toLowerCase().trim();

    const user = isDbConnected()
      ? await User.findOne({ email: normalizedEmail })
      : memoryUsers.find(u => u.email === normalizedEmail);

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    return res.json({
      token,
      user: { id: String(user._id || user.id), name: user.name, email: user.email }
    });
  } catch (err) {
    return next(err);
  }
};

exports.me = async (req, res) => {
  return res.json({ user: req.user });
};
