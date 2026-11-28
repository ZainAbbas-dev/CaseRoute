const jwt = require('jsonwebtoken');
const prisma = require('../db');

function identity(token) {
  try {
    const claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return Number.isSafeInteger(claims.id) && claims.id > 0 ? claims : null;
  } catch {
    return null;
  }
}

function requireUser(req, res, next) {
  req.user = identity(req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]);
  if (!req.user) return res.status(401).json({ error: 'Sign in to continue.' });
  next();
}

async function requireAdmin(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { role: true } });
    if (user?.role !== 'ADMIN') return res.status(403).json({ error: 'Administrator access required.' });
    next();
  } catch (error) {
    next(error);
  }
}

async function requireLawyer(req, res, next) {
  try {
    const lawyer = await prisma.user.findUnique({
      where: { id: req.user.id, role: 'LAWYER' },
      select: { isVerified: true, strikes: true },
    });
    if (!lawyer) return res.status(403).json({ error: 'Lawyer access required.' });
    req.lawyer = lawyer;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { identity, requireUser, requireAdmin, requireLawyer };
