// Authorization middleware: every protected route checks the token AND
// the role on the server. Hiding buttons in the UI is never the security.
const authService = require('../services/authService');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const profile = await authService.authenticate(token);
    if (!profile) return res.status(401).json({ error: 'Please log in first' });
    req.user = profile;
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to do this' });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
