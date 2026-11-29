require('dotenv').config();
const { randomUUID } = require('node:crypto');
const prisma = require('../db');
const storage = require('../services/storage');

async function run() {
  if (!['migrate', 'cleanup'].includes(process.argv[2])) throw new Error('Choose migrate or cleanup.');
  if (process.argv[2] === 'migrate') {
    let cursor = 0;
    for (;;) {
      const rows = await prisma.document.findMany({
        where: { storageState: 'LEGACY', deletedAt: null, id: { gt: cursor } }, orderBy: { id: 'asc' }, take: 10,
      });
      if (!rows.length) break;
      for (const row of rows) {
        cursor = row.id;
        const body = /;base64,([A-Za-z0-9+/]+={0,2})$/.exec(row.fileData || '');
        const file = body && { originalname: row.fileName, mimetype: row.fileType, buffer: Buffer.from(body[1], 'base64') };
        if (!storage.validateFile(file)) { console.log('Unsupported legacy document', row.id); continue; }
        if (await storage.scan(file.buffer) !== 'AVAILABLE') { console.log('Legacy document requires review', row.id); continue; }
        const key = `documents/${row.caseId}/legacy-${row.id}-${randomUUID()}`;
        try {
          await storage.put(key, file.buffer, file.mimetype);
          const verified = await storage.get(key);
          if (!file.buffer.equals(verified)) throw new Error('Stored payload did not match.');
          const result = await prisma.document.updateMany({
            where: { id: row.id, storageState: 'LEGACY', deletedAt: null },
            data: { objectKey: key, sizeBytes: file.buffer.length, storageState: 'AVAILABLE', fileData: null },
          });
          if (!result.count) await storage.remove(key);
        } catch (error) {
          await storage.remove(key).catch(() => {});
          throw error;
        }
      }
    }
  } else {
    const old = new Date(Date.now() - 86400000);
    const rows = await prisma.document.findMany({
      where: { objectKey: { not: null }, OR: [
        { storageState: { in: ['DELETED', 'REJECTED', 'UPLOAD_FAILED'] } },
        { storageState: 'UPLOADING', createdAt: { lt: old } },
        { storageState: 'QUARANTINED' },
      ] },
      orderBy: { id: 'asc' }, take: 200,
    });
    for (const row of rows) {
      if (row.storageState === 'QUARANTINED') {
        const state = await storage.scan(await storage.get(row.objectKey));
        const changed = await prisma.document.updateMany({ where: { id: row.id, storageState: 'QUARANTINED' }, data: { storageState: state } });
        if (!changed.count || state !== 'REJECTED') continue;
      }
      await storage.remove(row.objectKey);
      await prisma.document.updateMany({
        where: { id: row.id, storageState: { in: ['DELETED', 'REJECTED', 'UPLOADING', 'UPLOAD_FAILED'] } },
        data: row.storageState === 'UPLOADING' ? { objectKey: null, storageState: 'UPLOAD_FAILED' } : { objectKey: null },
      });
    }
    for await (const object of storage.objects()) {
      if (!object.Key || !object.LastModified || object.LastModified >= old) continue;
      if (!(await prisma.document.findUnique({ where: { objectKey: object.Key }, select: { id: true } }))) {
        await storage.remove(object.Key);
      }
    }
  }
}

run().catch((error) => { console.error('Document maintenance failed:', error.code || error.name); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
