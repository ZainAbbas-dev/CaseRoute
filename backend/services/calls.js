const prisma = require('../db');
const { readSession } = require('./session');
const { room, readOnly, findMemberCase, sendToMembers } = require('./communication');

const active = ['RINGING', 'CONNECTED'];
const callView = (record) => ({
  id: record.id, callerId: record.callerId, recipientId: record.recipientId, status: record.status,
  createdAt: record.createdAt, answeredAt: record.answeredAt, endedAt: record.endedAt,
});

module.exports = function registerCalls(io, socket) {
  async function finish(call, record, status) {
    const result = await prisma.callRecord.updateMany({
      where: { id: call.id, status: call.status }, data: { status, endedAt: new Date() },
    });
    if (result.count) await sendToMembers(io, record, [call.callerId, call.recipientId], 'call_state', { ...callView(call), status, caseId: record.id });
    return result.count;
  }

  function handle(event, handler) {
    socket.on(event, async (payload, ack) => {
      if (typeof ack !== 'function') return;
      try {
        const user = await readSession(socket.handshake.auth?.token);
        const record = user?.emailVerifiedAt && await findMemberCase(Number(payload?.caseId), user.id);
        if (!record?.lawyerId || readOnly(record.status) || !socket.rooms.has(room(record.id, user.id))) {
          return ack({ error: 'This call is unavailable.' });
        }
        ack(await handler(payload, user, record));
      } catch (error) {
        ack({ error: error.code === 'P2002' ? 'A call is already active.' : 'Could not complete this call action.' });
      }
    });
  }

  handle('call_start', async (_, user, record) => {
    const call = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Case" WHERE id = ${record.id} FOR UPDATE`;
      const found = await findMemberCase(record.id, user.id, tx);
      if (!found?.lawyerId || readOnly(found.status)) return null;
      const recipientId = user.id === found.userId ? found.lawyerId : found.userId;
      const conversation = await tx.conversation.upsert({ where: { caseId: found.id }, create: { caseId: found.id }, update: {} });
      const now = new Date();
      await tx.callRecord.updateMany({
        where: { conversationId: conversation.id, status: 'RINGING', createdAt: { lt: new Date(now - 30000) } },
        data: { status: 'MISSED', endedAt: now },
      });
      const existing = await tx.callRecord.findFirst({
        where: { conversationId: conversation.id, status: 'CONNECTED' }, select: { id: true, callerSocket: true, recipientSocket: true },
      });
      if (existing) {
        const live = await io.in([existing.callerSocket, existing.recipientSocket].filter(Boolean)).fetchSockets();
        if (live.length < 2) await tx.callRecord.updateMany({
          where: { id: existing.id, status: 'CONNECTED' }, data: { status: 'FAILED', endedAt: now },
        });
      }
      return tx.callRecord.create({ data: { conversationId: conversation.id, callerId: user.id, recipientId, callerSocket: socket.id } });
    });
    if (!call) return { error: 'This call is unavailable.' };
    await sendToMembers(io, record, [call.recipientId], 'call_state', { ...callView(call), caseId: record.id });
    setTimeout(async () => {
      try { await finish(call, record, 'MISSED'); } catch { /* Rechecked on the next call start. */ }
    }, 30000).unref();
    return { call: callView(call) };
  });

  async function getCall(payload, user, record) {
    const id = Number(payload.callId);
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) return null;
    return prisma.callRecord.findFirst({
      where: { id, conversation: { caseId: record.id }, OR: [
        { callerId: user.id, recipientId: user.id === record.userId ? record.lawyerId : record.userId },
        { recipientId: user.id, callerId: user.id === record.userId ? record.lawyerId : record.userId },
      ] },
    });
  }

  handle('call_action', async (payload, user, record) => {
    const call = await getCall(payload, user, record);
    if (!call || !active.includes(call.status)) return { error: 'This call has ended.' };
    const caller = call.callerId === user.id;
    const bound = (caller ? call.callerSocket : call.recipientSocket) === socket.id;
    if (payload.action === 'accept' && !caller && call.status === 'RINGING') {
      const result = await prisma.callRecord.updateMany({
        where: { id: call.id, status: 'RINGING', recipientId: user.id }, data: { status: 'CONNECTED', answeredAt: new Date(), recipientSocket: socket.id },
      });
      if (!result.count) return { error: 'This call is no longer ringing.' };
      const updated = await prisma.callRecord.findUnique({ where: { id: call.id } });
      await sendToMembers(io, record, [call.callerId, call.recipientId], 'call_state', { ...callView(updated), caseId: record.id, recipientSocket: socket.id });
      return { call: callView(updated) };
    }
    const outcome = payload.action === 'decline' && !caller && call.status === 'RINGING' ? 'DECLINED'
      : payload.action === 'cancel' && caller && bound && call.status === 'RINGING' ? 'CANCELLED'
        : payload.action === 'end' && bound && call.status === 'CONNECTED' ? 'ENDED'
          : payload.action === 'failed' && bound ? 'FAILED' : null;
    if (!outcome) return { error: 'That call action is unavailable.' };
    if (!(await finish(call, record, outcome))) return { error: 'This call changed before the action completed.' };
    return { ok: true };
  });

  handle('call_signal', async (payload, user, record) => {
    const call = await getCall(payload, user, record);
    if (!call || call.status !== 'CONNECTED') return { error: 'This call has ended.' };
    const isCaller = user.id === call.callerId;
    const [own, peer] = isCaller ? [call.callerSocket, call.recipientSocket] : [call.recipientSocket, call.callerSocket];
    if (own !== socket.id || !peer) return { error: 'Signaling is unavailable.' };
    const { signal } = payload;
    if (!signal || typeof signal !== 'object' || JSON.stringify(signal).length > 24000 ||
        !['offer', 'answer', 'candidate'].includes(signal.type)) return { error: 'Invalid call signal.' };
    if ((signal.type === 'offer' && !isCaller) || (signal.type === 'answer' && isCaller)) return { error: 'Invalid call signal.' };
    const peers = await io.in(peer).fetchSockets();
    const identity = peers.length === 1 && await readSession(peers[0].handshake.auth?.token);
    if (identity?.id !== (isCaller ? call.recipientId : call.callerId) || !identity.emailVerifiedAt) return { error: 'The other participant is unavailable.' };
    peers[0].emit('call_signal', { caseId: record.id, callId: call.id, signal });
    return { ok: true };
  });

  handle('call_check', async (payload, user, record) => {
    const call = await getCall(payload, user, record);
    return call && active.includes(call.status) ? { ok: true } : { error: 'This call has ended.' };
  });

  socket.on('disconnect', async () => {
    try {
      const calls = await prisma.callRecord.findMany({
        where: { status: { in: active }, OR: [{ callerSocket: socket.id }, { recipientSocket: socket.id }] },
        include: { conversation: { select: { caseId: true } } },
      });
      for (const call of calls) await finish(call, { id: call.conversation.caseId }, 'FAILED');
    } catch (error) { console.error('Call cleanup failed:', error.code || error.name); }
  });
};

module.exports.callView = callView;
