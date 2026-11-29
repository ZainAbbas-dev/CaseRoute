const express = require('express');
const router = express.Router();
const prisma = require('../db');
const { requireUser, requireAdmin } = require('../middleware/auth');
const { availableActions } = require('../services/case-workflow');

router.use(requireUser, requireAdmin);

const lawyerFields = {
  id: true, name: true, email: true, strikes: true, isVerified: true,
  lawyerProfile: { select: { specialization: true, rating: true, reviewCount: true, suspendedAt: true } },
};


router.get('/stats', async (req, res) => {
  try {
    // Correctly count real-time data from the database
    const [totalUsers, totalCases, pendingCount, assignedCount] = await Promise.all([
      prisma.user.count(),
      prisma.case.count(),
      prisma.case.count({ where: { status: 'AWAITING_ASSIGNMENT' } }),
      prisma.case.count({ where: { status: 'ASSIGNED' } })
    ]);

    const lawyers = await prisma.user.findMany({
      where: { role: 'LAWYER' },
      select: lawyerFields
    });

    res.json({
      stats: { totalUsers, totalCases, pendingCases: pendingCount, assignedCases: assignedCount },
      lawyers: lawyers.map((lawyer) => ({ ...lawyer, isBanned: lawyer.strikes >= 3 }))
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch admin stats" });
  }
});

router.get('/case-oversight', async (req, res, next) => {
  try {
    const records = await prisma.case.findMany({
      orderBy: { id: 'desc' }, take: 100,
      select: { id: true, status: true, category: true, createdAt: true, lawyerId: true, userId: true },
    });
    res.json(records.map(({ userId, lawyerId, ...record }) => ({
      ...record, actions: availableActions({ ...record, userId, lawyerId }, req.user),
    })));
  } catch (error) { next(error); }
});

router.get('/accounts', async (req, res, next) => {
  try {
    res.json(await prisma.user.findMany({
      orderBy: { id: 'desc' }, take: 100,
      select: { id: true, name: true, email: true, role: true, emailVerifiedAt: true, strikes: true },
    }));
  } catch (error) { next(error); }
});

router.put('/lawyer/:id/strike', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    return res.status(400).json({ error: 'Invalid lawyer ID.' });
  }
  try {
    const lawyer = await prisma.user.update({
      where: { id, role: 'LAWYER', strikes: { lt: 3 } },
      data: { strikes: { increment: 1 } },
    });
    const isBanned = lawyer.strikes >= 3;
    const message = isBanned ? 'Lawyer reached 3 strikes and has been banned.' : 'Strike issued.';
    res.json({ message, strikes: lawyer.strikes, isBanned });
  } catch (error) {
    const conflict = error.code === 'P2025';
    res.status(conflict ? 409 : 500).json({ error: conflict ? 'This lawyer cannot receive another strike.' : 'Failed to issue strike.' });
  }
});

router.get('/verification-queue', async (req, res) => {
  try {
    const queue = await prisma.user.findMany({
      where: {
        role: 'LAWYER',
        isVerified: false,
        verificationRejectedAt: null,
        strikes: { lt: 3 },
        lawyerProfile: { is: { barIdImageUrl: { not: null } } },
      },
      select: {
        ...lawyerFields,
        lawyerProfile: { select: { specialization: true, barIdImageUrl: true, licenseNumber: true, qualifications: true, jurisdiction: true } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    res.json(queue);
  } catch {
    res.status(500).json({ error: 'Failed to fetch verification queue.' });
  }
});

router.put('/lawyer/:id/:decision', async (req, res) => {
  const { decision } = req.params;
  const id = Number(req.params.id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (!['verify', 'reject', 'suspend'].includes(decision) || !Number.isSafeInteger(id) || id < 1 ||
      id > 2147483647 || reason.length > 2000 || (decision !== 'verify' && !reason)) {
    return res.status(400).json({ error: 'Enter a valid decision and a reason for rejection or suspension.' });
  }
  try {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id} FOR UPDATE`;
      const lawyer = await tx.user.findUnique({
        where: { id, role: 'LAWYER', strikes: { lt: 3 } },
        select: { isVerified: true, verificationRejectedAt: true, lawyerProfile: true },
      });
      if (!lawyer?.lawyerProfile) return false;
      const profile = lawyer.lawyerProfile;
      if (decision === 'suspend' ? !lawyer.isVerified || !!profile.suspendedAt :
          lawyer.isVerified || !!lawyer.verificationRejectedAt || !profile.barIdImageUrl ||
          (decision === 'verify' && (!profile.licenseNumber || !profile.qualifications || !profile.jurisdiction))) return false;
      await tx.user.update({ where: { id }, data: {
        isVerified: decision === 'verify', verificationRejectedAt: decision === 'verify' ? null : new Date(),
      }, select: { id: true } });
      await tx.lawyerProfile.update({ where: { userId: id }, data: { suspendedAt: decision === 'suspend' ? new Date() : null } });
      const pending = await tx.verificationRecord.findFirst({ where: { lawyerId: id, decision: 'PENDING' }, orderBy: { id: 'desc' } });
      const review = { reviewerId: req.user.id, decidedAt: new Date(), decision: decision === 'verify' ? 'APPROVED' : 'REJECTED', reason: reason || null };
      if (pending) await tx.verificationRecord.update({ where: { id: pending.id }, data: review });
      else await tx.verificationRecord.create({ data: { lawyerId: id, ...review } });
      await tx.auditLog.create({ data: { actorId: req.user.id, action: decision, resource: 'lawyer-verification', resourceId: String(id) } });
      return true;
    });
    if (!updated) return res.status(409).json({ error: 'This decision is no longer available or the credentials are incomplete.' });
    res.json({ message: decision === 'verify' ? 'Lawyer approved.' : decision === 'suspend' ? 'Lawyer suspended.' : 'Verification rejected.' });
  } catch (error) {
    console.error("Verification decision failed:", error.code || error.name);
    res.status(500).json({ error: 'Could not save the verification decision.' });
  }
});

module.exports = router;
