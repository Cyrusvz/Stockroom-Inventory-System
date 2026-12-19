function requireLogin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Not logged in' });
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ error: 'Not logged in' });
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ error: 'Not allowed' });
    }
    next();
  };
}

function requirePage(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.redirect('/login.html');
  }
  next();
}

module.exports = { requireLogin, requireRole, requirePage };
