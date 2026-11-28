const prisma = require('./db');
const { identity, requireUser } = require('./middleware/auth');

const sender = { select: { name: true, role: true } };
const room = (caseId, userId) => `case_${caseId}_user_${userId}`;

function findMemberCase(caseId, userId) {
  if (!Number.isSafeInteger(caseId) || caseId <= 0 || caseId > 2147483647) return null;
  return prisma.case.findFirst({
    where: { id: caseId, OR: [{ userId }, { lawyerId: userId }] },
    select: { id: true, userId: true, lawyerId: true },
  });
}

function registerChat(app, io) {
  io.use((socket, next) => {
    if (!identity(socket.handshake.auth?.token)) return next(new Error('Sign in to use chat.'));
    next();
  });

  io.on('connection', (socket) => {
    socket.on('join_case_room', async (value, acknowledge) => {
      if (typeof acknowledge !== 'function') return;
      const user = identity(socket.handshake.auth.token);
      try {
        const caseRecord = user && await findMemberCase(Number(value), user.id);
        if (!caseRecord) return acknowledge({ error: 'You do not have access to this chat.' });
        await socket.join(room(caseRecord.id, user.id));
        acknowledge({ ok: true });
      } catch (error) {
        console.error('Chat room join failed:', error);
        acknowledge({ error: 'Could not join this chat.' });
      }
    });

    socket.on('send_message', async (payload, acknowledge) => {
      if (typeof acknowledge !== 'function') return;
      const user = identity(socket.handshake.auth.token);
      const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
      const requestId = payload?.requestId;
      if (!text || text.length > 5000 || typeof requestId !== 'string' ||
          !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestId)) {
        return acknowledge({ error: 'Enter a message of 1–5000 characters.' });
      }

      try {
        const caseRecord = user && await findMemberCase(Number(payload.caseId), user.id);
        if (!caseRecord) return acknowledge({ error: 'You do not have access to this chat.' });

        const fields = { senderId: user.id, caseId: caseRecord.id, requestId, text };
        const message = await prisma.message.upsert({
          where: { senderId_requestId: { senderId: user.id, requestId } },
          create: fields,
          update: {},
          include: { sender },
        });
        if (message.caseId !== caseRecord.id || message.text !== text) {
          return acknowledge({ error: 'This message could not be confirmed. Edit the draft before retrying.' });
        }

        const recipients = [caseRecord.userId, caseRecord.lawyerId].filter(Boolean);
        io.to(recipients.map((memberId) => room(caseRecord.id, memberId))).emit('receive_message', message);
        acknowledge({ message });
      } catch (error) {
        console.error('Chat message save failed:', error);
        acknowledge({ error: 'Message could not be saved. Your draft is still here.' });
      }
    });
  });

  app.get('/api/messages/:caseId', requireUser, async (req, res) => {
    try {
      const caseRecord = await findMemberCase(Number(req.params.caseId), req.user.id);
      if (!caseRecord) return res.status(403).json({ error: 'You do not have access to this chat.' });

      const messages = await prisma.message.findMany({
        where: { caseId: caseRecord.id },
        include: { sender },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      res.json(messages);
    } catch (error) {
      console.error('Chat history load failed:', error);
      res.status(500).json({ error: 'Could not load chat history.' });
    }
  });
}

module.exports = registerChat;
