const express = require('express');
const router = express.Router();
const prisma = require('../db');
const { requireUser, requireAdmin } = require('../middleware/auth');

router.use(requireUser, requireAdmin);

const lawyerFields = {
  id: true, name: true, email: true, strikes: true, isVerified: true,
  lawyerProfile: { select: { specialization: true, rating: true, reviewCount: true } },
};


router.get('/stats', async (req, res) => {
  try {
    // Correctly count real-time data from the database
    const [totalUsers, totalCases, pendingCount, assignedCount] = await Promise.all([
      prisma.user.count(),
      prisma.case.count(),
      prisma.case.count({ where: { status: 'PENDING' } }),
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

// Add this to backend/routes/admin.js

router.get('/stalled-cases', async (req, res) => {
  try {
    // Find cases that are ASSIGNED but have NO messages
    const stalledCases = await prisma.case.findMany({
      where: {
        status: 'ASSIGNED',
        messages: {
          none: {}, // Logic: The case has zero messages
        },
      },
      include: {
        user: { select: { name: true, email: true } },
        lawyer: { select: { name: true, email: true } },
      },
      orderBy: {
        createdAt: 'asc', // Show the oldest stalled cases first
      },
    });

    res.json(stalledCases);
  } catch (error) {
    console.error("Error fetching stalled cases:", error);
    res.status(500).json({ error: "Failed to fetch stalled cases" });
  }
});

// ACTION: Re-open a stalled case to the marketplace
router.put('/cases/:id/reopen', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
      return res.status(400).json({ error: 'Invalid case ID.' });
    }
    await prisma.case.update({
      where: { id, status: 'ASSIGNED', messages: { none: {} } },
      data: {
        status: 'PENDING',
        lawyerId: null, // Remove the inactive lawyer
      },
    });
    res.json({ message: "Case returned to marketplace successfully." });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(409).json({ error: 'This case is no longer eligible to reopen.' });
    }
    res.status(500).json({ error: "Failed to re-open case" });
  }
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
        lawyerProfile: { isNot: null },
      },
      select: {
        ...lawyerFields,
        lawyerProfile: { select: { specialization: true, barIdImageUrl: true } },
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
  if (!['verify', 'reject'].includes(decision) || !Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    return res.status(400).json({ error: 'Invalid verification decision.' });
  }

  try {
    const { count } = await prisma.user.updateMany({
      where: { id, role: 'LAWYER', isVerified: false, verificationRejectedAt: null, strikes: { lt: 3 } },
      data: decision === 'verify' ? { isVerified: true } : { verificationRejectedAt: new Date() },
    });
    if (!count) return res.status(409).json({ error: 'This lawyer is no longer awaiting review.' });
    res.json({ message: decision === 'verify' ? 'Lawyer approved.' : 'Verification rejected.' });
  } catch (error) {
    console.error("Verification decision failed:", error);
    res.status(500).json({ error: 'Could not save the verification decision.' });
  }
});

module.exports = router;
