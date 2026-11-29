const prisma = require('../db');
const { readSession } = require('../services/session');

async function requireSession(req, res, next) {
  try {
    req.user = await readSession(req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]);
    if (!req.user) return res.status(401).json({ error: 'Sign in to continue.' });
    next();
  } catch (error) {
    next(error);
  }
}

function requireUser(req, res, next) {
  requireSession(req, res, (error) => {
    if (error) return next(error);
    if (!req.user.emailVerifiedAt) return res.status(403).json({ error: 'Verify your email first.', code: 'EMAIL_UNVERIFIED' });
    next();
  });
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

module.exports = { requireSession, requireUser, requireAdmin, requireLawyer };
