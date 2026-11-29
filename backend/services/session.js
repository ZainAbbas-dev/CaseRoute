const crypto = require('node:crypto');
const prisma = require('../db');

const digest = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.session.create({
    data: { id: digest(token), userId, expiresAt: new Date(Date.now() + 86400000) },
  });
  return token;
}

async function readSession(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await prisma.session.findUnique({
    where: { id: digest(token), expiresAt: { gt: new Date() } },
    select: { id: true, user: { select: { id: true, role: true, emailVerifiedAt: true, strikes: true } } },
  });
  if (!session || (session.user.role === 'LAWYER' && session.user.strikes >= 3)) return null;
  return { ...session.user, sessionId: session.id };
}

module.exports = { createSession, readSession, digest };
