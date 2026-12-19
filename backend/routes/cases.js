const express = require('express');
const router = express.Router();
// Use the single instance we created in db.js to avoid 'undefined' errors
const { requireUser, requireLawyer } = require('../middleware/auth');
const prisma = require('../db');
router.use(requireUser);
const member = (id) => ({ OR: [{ userId: id }, { lawyerId: id }] });



// GET: Fetch all cases for a specific user
router.get('/user/:userId', async (req, res) => {
  if (Number(req.params.userId) !== req.user.id) return res.sendStatus(403);
  try {
    const userCases = await prisma.case.findMany({
      where: { userId: parseInt(req.params.userId) },
      include: {
        lawyer: { select: { name: true } },
        milestones: { select: { id: true, completedAt: true, title: true, dueAt: true }, orderBy: { dueAt: 'asc' } },
        updates: { where: { kind: 'PROGRESS' }, select: { body: true, createdAt: true }, orderBy: { id: 'desc' }, take: 1 },
        _count: { select: { documents: { where: { storageState: 'AVAILABLE', deletedAt: null } } } },
      },
      orderBy: { createdAt: 'desc' }
    });
    res.status(200).json(userCases);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch user cases" });
  }
});

// GET: Fetch a single case by ID (Updated to include lawyer profile data)
router.get('/single/:id', async (req, res) => {
  try {
    const singleCase = await prisma.case.findUnique({
      where: { id: Number(req.params.id), ...member(req.user.id) },
      include: { 
        _count: { select: { documents: { where: { storageState: 'AVAILABLE', deletedAt: null } } } },
        lawyer: { 
          select: { id: true, name: true, lawyerProfile: { select: {
            specialization: true, experience: true, location: true, rating: true, reviewCount: true, profileImage: true,
          } } }
        } 
      }
    });
    if (!singleCase) return res.status(404).json({ error: "Case not found" });
    res.status(200).json(singleCase);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch case" });
  }
});

// GET: Fetch all cases for a specific lawyer
router.get('/single/lawyer/:lawyerId', requireLawyer, async (req, res) => {
  if (Number(req.params.lawyerId) !== req.user.id || req.lawyer.strikes >= 3) {
    return res.status(403).json({ error: 'You do not have access to these cases.' });
  }
  try {
    const activeCases = await prisma.case.findMany({
      where: { lawyerId: req.user.id },
      include: { user: { select: { name: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
    });
    res.json(activeCases);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch lawyer cases" });
  }
});

module.exports = router;
