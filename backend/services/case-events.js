const prisma = require('../db');
const { readSession } = require('./session');

const userRoom = id => `progress_user_${id}`;
const adminRoom = 'progress_admins';

// Only invalidation metadata travels over the socket. Authorized HTTP reads
// remain the source of truth, including after reassignment or reconnect.
async function publishCaseChange(io, caseId, extraIds = []) {
  if (!io || !caseId) return;
  try {
    const record = await prisma.case.findUnique({ where: { id: caseId }, select: { userId: true, lawyerId: true } });
    if (!record) return;
    const ids = [...new Set([record.userId, record.lawyerId, ...extraIds].filter(Boolean))];
    const sockets = await io.in([...ids.map(userRoom), adminRoom]).fetchSockets();
    await Promise.all(sockets.map(async socket => {
      const user = await readSession(socket.handshake.auth?.token);
      if (!user?.emailVerifiedAt) return socket.disconnect();
      if (ids.includes(user.id) || user.role === 'ADMIN') socket.emit('case_changed', { caseId });
    }));
  } catch (error) {
    // A notification failure must not turn a committed mutation into an HTTP
    // error that would encourage duplicate submissions.
    console.error('Case notification failed:', error.code || error.name);
  }
}

module.exports = { publishCaseChange, userRoom, adminRoom };
