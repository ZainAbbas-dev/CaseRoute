const prisma = require('../db');
const { readSession } = require('./session');

const room = (caseId, userId) => `case_${caseId}_user_${userId}`;
const readOnly = (status) => ['RESOLVED', 'CLOSED', 'CANCELLED'].includes(status);
const validId = (value) => Number.isSafeInteger(value) && value > 0 && value <= 2147483647;

function findMemberCase(caseId, userId, db = prisma) {
  if (!validId(caseId)) return null;
  return db.case.findFirst({
    where: { id: caseId, OR: [{ userId }, { lawyerId: userId }] },
    select: { id: true, userId: true, lawyerId: true, status: true },
  });
}

function messageScope(record, userId) {
  return record.userId === userId ? {} : { OR: [{ senderId: userId }, { recipientId: userId }] };
}

async function sendToMembers(io, record, ids, event, data) {
  const members = [...new Set(ids.filter(Boolean))];
  if (!members.length) return;
  const sockets = await io.in(members.map((id) => room(record.id, id))).fetchSockets();
  await Promise.all(sockets.map(async (socket) => {
    const identity = await readSession(socket.handshake.auth?.token);
    if (!identity?.emailVerifiedAt) return socket.disconnect();
    if (members.includes(identity.id)) socket.emit(event, data);
  }));
}

module.exports = { room, readOnly, validId, findMemberCase, messageScope, sendToMembers };
