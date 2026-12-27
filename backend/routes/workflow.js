const express = require('express');
const prisma = require('../db');
const { requireUser } = require('../middleware/auth');
const { assess, categories } = require('../services/classification');
const {
  WorkflowError, fail, id, text, date, draftFields, lockCase, relationship,
  availableActions, transition, rank, findPossibleConflict, eligible,
} = require('../services/case-workflow');

const router = express.Router();
const { publishCaseChange } = require('../services/case-events');
router.use(requireUser);
const endpoint = (handler) => async (req, res, next) => {
  try {
    const mutation = req.method !== 'GET' && req.path !== '/assessment' &&
      !(req.route.path === '/cases/:caseId/updates' && req.body?.kind === 'INTERNAL') && req.params.action !== 'screen';
    let caseId = req.params.caseId ? id(req.params.caseId) : null;
    let target;
    if (mutation && req.params.requestId) {
      target = await prisma.caseRequest.findUnique({ where: { id: id(req.params.requestId) }, select: { caseId: true, lawyerId: true } });
      caseId = target?.caseId;
    }
    const before = mutation && caseId ? await prisma.case.findUnique({ where: { id: caseId }, select: { lawyerId: true } }) : null;
    await handler(req, res);
    if (mutation && res.statusCode < 400) await publishCaseChange(req.app.get('io'), caseId || res.locals.caseId,
      [before?.lawyerId, target?.lawyerId,
        req.route.path === '/cases/:caseId/requests' ? Number(req.body?.lawyerId) : null]);
  }
  catch (error) {
    if (error instanceof WorkflowError) return res.status(error.status).json({ error: error.message });
    if (error.code === 'P2002') return res.status(409).json({ error: 'Another request is already open.' });
    next(error);
  }
};
const transact = (handler) => prisma.$transaction(handler);
const caseFor = async (req) => {
  const record = await prisma.case.findUnique({ where: { id: id(req.params.caseId) } });
  if (!record) fail(404, 'Case not found.');
  return record;
};
const clientOnly = (record, user) => {
  if (relationship(record, user) !== 'client') fail(404, 'Case not found.');
};
const memberOnly = (record, user) => {
  if (!['client', 'lawyer'].includes(relationship(record, user))) fail(404, 'Case not found.');
};
const canEdit = (record, user) => {
  if (relationship(record, user) !== 'lawyer' || !['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(record.status)) fail(409, 'This case cannot be updated.');
};

router.post('/assessment', endpoint(async (req, res) => {
  if (req.user.role !== 'USER') fail(403, 'Client access required.');
  res.json({ ...assess(draftFields(req.body ?? {})), categories });
}));

router.post('/cases', endpoint(async (req, res) => {
  if (req.user.role !== 'USER') fail(403, 'Client access required.');
  const body = req.body ?? {};
  const fields = draftFields(body);
  const record = await transact(async (tx) => {
    let item = await tx.case.create({ data: { ...fields, userId: req.user.id, status: 'DRAFT' } });
    await tx.caseHistory.create({ data: { caseId: item.id, actorId: req.user.id, event: 'draft', toStatus: 'DRAFT' } });
    if (body.confirm === true) {
      item = await transition(tx, item, req.user, 'submit');
      item = await transition(tx, item, req.user, 'assess');
      item = await transition(tx, item, req.user, 'confirm', { category: body.category, categoryOther: body.categoryOther });
    }
    return item;
  });
  res.locals.caseId = record.id;
  res.status(201).json(record);
}));

router.put('/cases/:caseId/draft', endpoint(async (req, res) => {
  const record = await transact(async (tx) => {
    const item = await lockCase(tx, id(req.params.caseId));
    clientOnly(item, req.user);
    if (item.status !== 'DRAFT') fail(409, 'Only drafts can be edited.');
    return tx.case.update({ where: { id: item.id }, data: draftFields(req.body ?? {}) });
  });
  res.json(record);
}));

router.get('/cases/:caseId', endpoint(async (req, res) => {
  const record = await caseFor(req);
  memberOnly(record, req.user);
  const lawyer = relationship(record, req.user) === 'lawyer';
  const [history, milestones, updates, requests] = await Promise.all([
    prisma.caseHistory.findMany({
      where: { caseId: record.id }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { actor: { select: { name: true, role: true } } },
    }),
    prisma.caseMilestone.findMany({ where: { caseId: record.id }, orderBy: { dueAt: 'asc' } }),
    prisma.caseUpdate.findMany({ where: { caseId: record.id, ...(lawyer ? { OR: [
      { kind: { not: 'INTERNAL' } }, { kind: 'INTERNAL', authorId: req.user.id },
    ] } : { kind: { not: 'INTERNAL' } }) }, orderBy: { id: 'desc' } }),
    lawyer ? [] : prisma.caseRequest.findMany({
      where: { caseId: record.id }, orderBy: { id: 'desc' },
      select: { id: true, status: true, createdAt: true, lawyer: { select: { name: true } } },
    }),
  ]);
  const timeline = history.map(({ actor, ...entry }) => ({
    ...entry, actorName: actor?.role === 'ADMIN' ? 'CaseRoute administrator' : actor?.name || 'Previous account',
  }));
  res.json({ record, history: timeline, milestones, updates, requests, actions: availableActions(record, req.user), assessment: { ...assess(record), categories } });
}));

router.get('/cases/:caseId/recommendations', endpoint(async (req, res) => {
  const record = await caseFor(req);
  clientOnly(record, req.user);
  res.json(record.status === 'AWAITING_ASSIGNMENT' ? await rank(record) : []);
}));

router.post('/cases/:caseId/requests', endpoint(async (req, res) => {
  const request = await transact(async (tx) => {
    const record = await lockCase(tx, id(req.params.caseId));
    clientOnly(record, req.user);
    if (record.status !== 'AWAITING_ASSIGNMENT') fail(409, 'This case is not awaiting assignment.');
    const lawyerId = id(req.body?.lawyerId);
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${lawyerId} FOR UPDATE`;
    if (!(await rank(record, tx)).some((lawyer) => lawyer.id === lawyerId)) fail(409, 'This lawyer is no longer eligible.');
    return tx.caseRequest.create({ data: { caseId: record.id, lawyerId } });
  });
  res.status(201).json(request);
}));

router.get('/requests/incoming', endpoint(async (req, res) => {
  if (req.user.role !== 'LAWYER') fail(403, 'Lawyer access required.');
  res.json(await prisma.caseRequest.findMany({
    where: { lawyerId: req.user.id }, orderBy: { id: 'desc' },
    select: { id: true, status: true, createdAt: true, reason: true,
      case: { select: { title: true, category: true, jurisdiction: true, opposingParties: true } },
      screening: { select: { result: true, checkedAt: true, potentialMatch: true } } },
  }));
}));

router.post('/requests/:requestId/:action', endpoint(async (req, res) => {
  const requestId = id(req.params.requestId);
  const action = req.params.action;
  const actor = req.user;
  const result = await transact(async (tx) => {
    const target = await tx.caseRequest.findUnique({ where: { id: requestId }, select: { caseId: true } });
    if (!target) fail(404, 'Request not found.');
    const record = await lockCase(tx, target.caseId);
    const request = await tx.caseRequest.findUnique({ where: { id: requestId }, include: { screening: true } });
    if (action === 'withdraw') clientOnly(record, actor);
    else if (request.lawyerId !== actor.id || actor.role !== 'LAWYER') fail(404, 'Request not found.');
    if (request.status !== 'PENDING' || record.status !== 'AWAITING_ASSIGNMENT') fail(409, 'This request is no longer open.');
    if (action === 'withdraw' || action === 'decline') {
      return tx.caseRequest.update({ where: { id: requestId }, data: {
        status: action === 'withdraw' ? 'WITHDRAWN' : 'DECLINED', reason: text(req.body?.reason, 1000) || null,
      } });
    }
    if (action === 'screen' || action === 'accept') {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${actor.id} FOR UPDATE`;
      if (!(await tx.user.findFirst({ where: { id: actor.id, ...eligible }, select: { id: true } }))) fail(409, 'Your profile is not eligible for new assignments.');
      const potentialMatch = await findPossibleConflict(tx, record, actor.id);
      if (action === 'screen') {
        const decision = req.body?.result;
        if (!['CLEAR', 'CONFLICT', 'PENDING'].includes(decision)) fail(400, 'Choose a screening decision.');
        const notes = text(req.body?.notes, 2000, decision === 'CONFLICT' || (decision === 'CLEAR' && potentialMatch));
        const fields = { result: decision, notes: notes || null, checkedAt: new Date(), potentialMatch };
        return tx.conflictScreening.upsert({ where: { requestId }, create: { requestId, ...fields }, update: fields });
      }
      if (request.screening?.result !== 'CLEAR' || (potentialMatch && !request.screening.potentialMatch)) {
        fail(409, 'Review and explicitly clear the conflict screening before accepting.');
      }
      await transition(tx, record, actor, 'assign', { lawyerId: actor.id });
      return tx.caseRequest.update({ where: { id: requestId }, data: { status: 'ACCEPTED' } });
    }
    fail(400, 'Unknown request action.');
  });
  res.json(result);
}));

router.post('/cases/:caseId/transition', endpoint(async (req, res) => {
  const { action, reason, category, categoryOther } = req.body ?? {};
  if (action === 'assign') fail(400, 'Use the screened lawyer request.');
  const result = await transact(async (tx) => {
    const record = await lockCase(tx, id(req.params.caseId));
    if (!relationship(record, req.user)) fail(404, 'Case not found.');
    return transition(tx, record, req.user, action, { reason, category, categoryOther });
  });
  res.json({ id: result.id, status: result.status });
}));

router.post('/cases/:caseId/updates', endpoint(async (req, res) => {
  const { kind, body } = req.body ?? {};
  if (!['INTERNAL', 'PROGRESS'].includes(kind)) fail(400, 'Choose an update visibility.');
  const entry = await transact(async (tx) => {
    const record = await lockCase(tx, id(req.params.caseId));
    canEdit(record, req.user);
    return tx.caseUpdate.create({ data: { caseId: record.id, authorId: req.user.id, kind, body: text(body, 5000, true) } });
  });
  res.status(201).json(entry);
}));

router.post('/cases/:caseId/milestones', endpoint(async (req, res) => {
  const { kind, title, dueAt } = req.body ?? {};
  const due = date(dueAt);
  if (!due || !['MILESTONE', 'DEADLINE', 'HEARING'].includes(kind)) fail(400, 'Choose a kind and a date.');
  const entry = await transact(async (tx) => {
    const record = await lockCase(tx, id(req.params.caseId));
    canEdit(record, req.user);
    return tx.caseMilestone.create({ data: { caseId: record.id, kind, title: text(title, 160, true), dueAt: due } });
  });
  res.status(201).json(entry);
}));

router.post('/cases/:caseId/milestones/:milestoneId/complete', endpoint(async (req, res) => {
  const entry = await transact(async (tx) => {
    const record = await lockCase(tx, id(req.params.caseId));
    canEdit(record, req.user);
    const result = await tx.caseMilestone.updateMany({
      where: { id: id(req.params.milestoneId), caseId: record.id, completedAt: null },
      data: { completedAt: new Date() },
    });
    if (!result.count) fail(409, 'This milestone is unavailable or already complete.');
    return result;
  });
  res.json(entry);
}));

module.exports = router;
