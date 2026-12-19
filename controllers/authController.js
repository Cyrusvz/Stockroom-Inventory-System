const bcrypt = require('bcryptjs');
const User = require('../models/userModel');

const DUMMY_HASH = bcrypt.hashSync('timing-protection-only', 12);

exports.login = async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Invalid request' });
    }

    const user = await User.findByUsername(username.trim());
    const valid = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

    if (!user || !valid) {
      return res.status(401).json({ error: 'Wrong username or password' });
    }

    req.session.regenerate(err => {
      if (err) return res.status(500).json({ error: 'Login failed' });
      req.session.user = { id: user.id, username: user.username, role: user.role };
      res.json(req.session.user);
    });
  } catch (error) {
    next(error);
  }
};

exports.logout = (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('sid');
    res.json({ ok: true });
  });
};

exports.me = (req, res) => {
  res.json(req.session.user);
};
