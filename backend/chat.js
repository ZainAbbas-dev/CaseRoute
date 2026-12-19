const prisma = require('./db');
const { requireUser } = require('./middleware/auth');
const { readSession } = require('./services/session');
const { room, readOnly, validId, findMemberCase, messageScope, sendToMembers } = require('./services/communication');
const registerCalls = require('./services/calls');
const { callView } = registerCalls;
const { userRoom, adminRoom } = require('./services/case-events');

const messageFields = {
  id: true, caseId: true, text: true, senderId: true, recipientId: true, readAt: true, createdAt: true,
  attachment: { select: { id: true, fileName: true, storageState: true, deletedAt: true } },
  sender: { select: { name: true, role: true } },
};

function registerChat(app, io) {
  io.use(async (socket, next) => {
    try {
      const user = await readSession(socket.handshake.auth?.token);
      if (!user?.emailVerifiedAt) return next(new Error('Sign in and verify your email to use chat.'));
      socket.data.identity = user;
      next();
    } catch { next(new Error('Chat authentication is unavailable.')); }
  });

  io.on('connection', (socket) => {
    socket.join(userRoom(socket.data.identity.id));
    if (socket.data.identity.role === 'ADMIN') socket.join(adminRoom);
    registerCalls(io, socket);
    const handle = (event, handler) => socket.on(event, async (payload, ack) => {
      if (typeof ack !== 'function') return;
      try {
        const user = await readSession(socket.handshake.auth.token);
        if (!user?.emailVerifiedAt) return ack({ error: 'Sign in to continue.' });
        ack(await handler(payload, user));
      } catch {
        ack({ error: event === 'send_message' ? 'Message could not be saved. Your draft is still here.' : 'Could not complete this action.' });
      }
    });

    handle('join_case_room', async (value, user) => {
      const record = await findMemberCase(Number(value), user.id);
      if (!record || !record.lawyerId) return { error: 'You do not have access to this chat.' };
      await socket.join(room(record.id, user.id));
      return { ok: true, readOnly: readOnly(record.status) };
    });

    let lastTyping = 0;
    handle('typing', async (payload, user) => {
      if (Date.now() - lastTyping < 1000) return { ok: true };
      lastTyping = Date.now();
      const record = await findMemberCase(Number(payload?.caseId), user.id);
      if (!record || !record.lawyerId || readOnly(record.status)) return { error: 'Conversation is unavailable.' };
      const peer = user.id === record.userId ? record.lawyerId : record.userId;
      await sendToMembers(io, record, [peer], 'peer_typing', { caseId: record.id });
      return { ok: true };
    });

    handle('read_messages', async (payload, user) => {
      const record = await findMemberCase(Number(payload?.caseId), user.id);
      const throughId = Number(payload?.throughId);
      if (!record || !validId(throughId)) return { error: 'Conversation is unavailable.' };
      const result = await prisma.message.updateMany({
        where: { caseId: record.id, recipientId: user.id, id: { lte: throughId }, readAt: null },
        data: { readAt: new Date() },
      });
      if (result.count) {
        const peer = user.id === record.userId ? record.lawyerId : record.userId;
        await sendToMembers(io, record, [peer], 'messages_read', { caseId: record.id, throughId, readerId: user.id });
      }
      return { ok: true };
    });

    handle('send_message', async (payload, user) => {
      const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
      const caseId = Number(payload?.caseId);
      const attachmentId = payload?.attachmentId == null ? null : Number(payload.attachmentId);
      const requestId = payload?.requestId;
      if (!validId(caseId) || (!text && !attachmentId) || text.length > 5000 ||
          (attachmentId !== null && !validId(attachmentId)) || typeof requestId !== 'string' ||
          !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestId)) return { error: 'Enter a valid message or attachment.' };

      const saved = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Case" WHERE id = ${caseId} FOR UPDATE`;
        const record = await findMemberCase(caseId, user.id, tx);
        if (!record || !record.lawyerId || readOnly(record.status)) return { error: 'This conversation is unavailable or read-only.' };
        const recipientId = record.userId === user.id ? record.lawyerId : record.userId;
        if (attachmentId && !(await tx.document.findFirst({
          where: { id: attachmentId, caseId, deletedAt: null, storageState: 'AVAILABLE' }, select: { id: true },
        }))) return { error: 'This attachment is unavailable.' };
        const conversation = await tx.conversation.upsert({ where: { caseId }, create: { caseId }, update: {} });
        const message = await tx.message.upsert({
          where: { senderId_requestId: { senderId: user.id, requestId } },
          update: {}, create: { senderId: user.id, recipientId, caseId, conversationId: conversation.id, requestId, text, attachmentId },
          select: messageFields,
        });
        if (message.caseId !== caseId || message.recipientId !== recipientId || message.text !== text ||
            (message.attachment?.id || null) !== attachmentId) return { error: 'This message could not be confirmed.' };
        return { record, message };
      });
      if (!saved.message) return saved;
      const { record, message } = saved;
      await sendToMembers(io, record, [user.id, message.recipientId], 'receive_message', message);
      return { message };
    });
  });

  app.get('/api/calls/:caseId', requireUser, async (req, res, next) => {
    try {
      const record = await findMemberCase(Number(req.params.caseId), req.user.id);
      if (!record) return res.sendStatus(404);
      const calls = await prisma.callRecord.findMany({ where: {
        conversation: { caseId: record.id }, OR: [{ callerId: req.user.id }, { recipientId: req.user.id }],
      }, orderBy: { id: 'desc' }, take: 50 });
      res.json(calls.map(callView));
    } catch (error) { next(error); }
  });

  app.get('/api/call-config', requireUser, (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const urls = (process.env.WEBRTC_ICE_URLS || '').split(',').map((value) => value.trim()).filter((url) => /^stuns?:|^turns?:/.test(url));
    const iceServers = urls.map((url) => ({
      urls: url, ...(url.startsWith('turn') && process.env.WEBRTC_TURN_USERNAME && process.env.WEBRTC_TURN_CREDENTIAL
        ? { username: process.env.WEBRTC_TURN_USERNAME, credential: process.env.WEBRTC_TURN_CREDENTIAL } : {}),
    }));
    res.json({ iceServers });
  });

  app.get('/api/messages/conversations', requireUser, async (req, res, next) => {
    try {
      if (!['USER', 'LAWYER'].includes(req.user.role)) return res.sendStatus(403);
      const rows = await prisma.case.findMany({
        where: { lawyerId: { not: null }, OR: [{ userId: req.user.id }, { lawyerId: req.user.id }] },
        orderBy: { id: 'desc' }, take: 100, select: { id: true, title: true, status: true },
      });
      const unread = await prisma.message.groupBy({
        by: ['caseId'], where: { caseId: { in: rows.map((item) => item.id) }, recipientId: req.user.id, readAt: null },
        _count: { _all: true },
      });
      const counts = new Map(unread.map((item) => [item.caseId, item._count._all]));
      res.json(rows.map((item) => ({ ...item, unread: counts.get(item.id) || 0 })));
    } catch (error) { next(error); }
  });

  app.get('/api/messages/unread', requireUser, async (req, res, next) => {
    try {
      const data = await prisma.message.groupBy({
        by: ['caseId'], where: { recipientId: req.user.id, readAt: null,
          case: { OR: [{ userId: req.user.id }, { lawyerId: req.user.id }] } }, _count: { _all: true },
      });
      res.json(data.map((item) => ({ caseId: item.caseId, unread: item._count._all })));
    } catch (error) { next(error); }
  });

  app.get('/api/messages/:caseId', requireUser, async (req, res, next) => {
    try {
      const record = await findMemberCase(Number(req.params.caseId), req.user.id);
      if (!record) return res.status(403).json({ error: 'You do not have access to this chat.' });
      const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
      const before = Number(req.query.before);
      const after = Number(req.query.after);
      const ascending = validId(after) && !validId(before);
      const rows = await prisma.message.findMany({
        where: { caseId: record.id, ...messageScope(record, req.user.id),
          ...(validId(before) ? { id: { lt: before } } : ascending ? { id: { gt: after } } : {}),
          ...(query ? { text: { contains: query, mode: 'insensitive' } } : {}) },
        select: messageFields, orderBy: { id: ascending ? 'asc' : 'desc' }, take: 50,
      });
      res.json(ascending ? rows : rows.reverse());
    } catch (error) { next(error); }
  });
}

module.exports = registerChat;
