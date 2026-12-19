const express = require('express');
const multer = require('multer');
const { randomUUID } = require('node:crypto');
const prisma = require('../db');
const storage = require('../services/storage');
const { requireUser } = require('../middleware/auth');

const router = express.Router();
const { publishCaseChange } = require('../services/case-events');
const locked = ['RESOLVED', 'CLOSED', 'CANCELLED'];
const metadata = { id: true, fileName: true, fileType: true, sizeBytes: true, category: true, description: true, storageState: true, createdAt: true, uploadedBy: true };
const integer = (value) => /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 2147483647 ? Number(value) : 0;
const whereMember = (id) => ({ OR: [{ userId: id }, { lawyerId: id }] });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: storage.LIMIT, files: 5, fields: 2, fieldSize: 4000 } }).array('files', 5);
const audit = (tx, user, action, id) => tx.auditLog.create({
  data: { actorId: user, action, resource: 'document', resourceId: String(id) },
});

router.use(requireUser);
router.use(async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (!['USER', 'LAWYER'].includes(req.user.role)) {
    await prisma.auditLog.create({ data: {
      actorId: req.user.id, action: 'access_denied', resource: 'document-access',
      resourceId: req.path.match(/^\/(?:case\/)?(\d+)/)?.[1] || null,
    } });
    return res.sendStatus(403);
  }
  next();
});

async function loadCase(req, res, next) {
  try {
    req.documentCase = await prisma.case.findFirst({
      where: { id: integer(req.params.caseId), ...whereMember(req.user.id) },
      select: { id: true, status: true },
    });
    if (!req.documentCase) return res.sendStatus(404);
    next();
  } catch (error) { next(error); }
}

router.get('/case/:caseId', loadCase, async (req, res, next) => {
  try {
    res.json(await prisma.document.findMany({
      where: { caseId: req.documentCase.id, deletedAt: null }, select: metadata, orderBy: { id: 'desc' },
    }));
  } catch (error) { next(error); }
});

router.get('/case/:caseId/history', loadCase, async (req, res, next) => {
  try {
    const ids = await prisma.document.findMany({ where: { caseId: req.documentCase.id }, select: { id: true, fileName: true } });
    const names = new Map(ids.map((item) => [String(item.id), item.fileName]));
    const logs = await prisma.auditLog.findMany({
      where: { resource: 'document', resourceId: { in: [...names.keys()] } },
      orderBy: { id: 'desc' }, take: 100,
      select: { id: true, action: true, resourceId: true, createdAt: true },
    });
    res.json(logs.map((entry) => ({ ...entry, fileName: names.get(entry.resourceId) })));
  } catch (error) { next(error); }
});

router.post('/case/:caseId', loadCase, (req, res, next) => {
  if (locked.includes(req.documentCase.status)) return res.status(409).json({ error: 'This case is read-only.' });
  upload(req, res, (error) => {
    if (error) return res.status(400).json({ error: 'Upload up to five files, 10 MB each.' });
    next();
  });
}, async (req, res, next) => {
  const { category = 'OTHER', description = '' } = req.body ?? {};
  if (!storage.categories.includes(category) || typeof description !== 'string' || description.length > 2000 ||
      !req.files?.length || req.files.some((file) => !storage.validateFile(file))) {
    return res.status(400).json({ error: 'Choose PDF, PNG, or JPEG files with matching file contents and extensions.' });
  }
  const results = [];
  try {
    for (const file of req.files) {
      const userId = req.user.id;
      const caseId = req.documentCase.id;
      const key = `documents/${caseId}/${randomUUID()}`;
      const row = await prisma.$transaction(async (tx) => {
        const authorized = await tx.$queryRaw`SELECT id FROM "Case" WHERE id = ${caseId}
          AND ("userId" = ${userId} OR "lawyerId" = ${userId})
          AND status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED') FOR UPDATE`;
        if (!authorized.length) throw Object.assign(new Error('This case is read-only or access has changed.'), { status: 409 });
        return tx.document.create({ data: {
          caseId, uploadedBy: userId, fileName: file.originalname.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 255) || 'document',
          fileType: file.mimetype, sizeBytes: file.size, category, description: description.trim(), objectKey: key, storageState: 'UPLOADING',
        } });
      });
      try {
        await storage.put(key, file.buffer, file.mimetype);
      } catch {
        await prisma.document.update({ where: { id: row.id }, data: { storageState: 'UPLOAD_FAILED' } });
        results.push({ id: row.id, fileName: row.fileName, storageState: 'UPLOAD_FAILED' });
        continue;
      }
      const state = await storage.scan(file.buffer);
      results.push(await prisma.$transaction(async (tx) => {
        const result = await tx.document.update({ where: { id: row.id }, data: { storageState: state }, select: metadata });
        await audit(tx, userId, `upload_${state.toLowerCase()}`, row.id);
        return result;
      }));
    }
    res.status(results.every((item) => item.storageState === 'UPLOAD_FAILED') ? 503 : 201).json(results);
    await publishCaseChange(req.app.get('io'), req.documentCase.id);
  } catch (error) { next(error); }
});

router.get('/:documentId/access', async (req, res, next) => {
  try {
    const document = await prisma.document.findFirst({
      where: { id: integer(req.params.documentId), deletedAt: null, case: whereMember(req.user.id) },
    });
    if (!document) return res.sendStatus(404);
    const preview = req.query.mode === 'preview';
    if (document.storageState === 'LEGACY' && document.fileData && !preview) {
      await audit(prisma, req.user.id, 'legacy_download', document.id);
      return res.json({ fileData: document.fileData, fileName: document.fileName });
    }
    if (document.storageState !== 'AVAILABLE' || !document.objectKey) {
      return res.status(409).json({ error: 'This file is not available for this action.' });
    }
    const url = await storage.signed(document, preview);
    await audit(prisma, req.user.id, preview ? 'preview_link_issued' : 'download_link_issued', document.id);
    res.json({ url, fileName: document.fileName });
  } catch (error) { next(error); }
});

router.delete('/:documentId', async (req, res, next) => {
  try {
    const documentId = integer(req.params.documentId);
    const userId = req.user.id;
    const document = await prisma.$transaction(async (tx) => {
      const found = await tx.document.findFirst({
        where: { id: documentId, deletedAt: null, uploadedBy: userId,
          case: { ...whereMember(userId), status: { notIn: locked } },
          storageState: { not: 'UPLOADING' } },
        select: { id: true, objectKey: true, caseId: true },
      });
      if (!found) return null;
      const changed = await tx.document.updateMany({
        where: { id: found.id, deletedAt: null, case: { ...whereMember(userId), status: { notIn: locked } } },
        data: { deletedAt: new Date(), storageState: 'DELETED', fileData: null },
      });
      if (!changed.count) return null;
      await audit(tx, userId, 'delete', documentId);
      return found;
    });
    if (!document) return res.sendStatus(404);
    if (document.objectKey) {
      try {
        await storage.remove(document.objectKey);
        await prisma.document.update({ where: { id: documentId }, data: { objectKey: null } });
      } catch { /* The maintenance command retries object removal. */ }
    }
    res.sendStatus(204);
    await publishCaseChange(req.app.get('io'), document.caseId);
  } catch (error) { next(error); }
});
module.exports = router;
