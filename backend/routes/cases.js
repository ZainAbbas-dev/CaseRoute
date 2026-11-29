const express = require('express');
const router = express.Router();
// Use the single instance we created in db.js to avoid 'undefined' errors
const { requireUser, requireLawyer } = require('../middleware/auth');
const prisma = require('../db');
router.use(requireUser);
const member = (id) => ({ OR: [{ userId: id }, { lawyerId: id }] });



// POST: Create a new case with MOCK AI Structuring
router.post('/', async (req, res) => {
  try {
    const { title, description } = req.body ?? {};
    if (req.user.role !== 'USER') return res.sendStatus(403);
    if (typeof title !== 'string' || !title.trim() || typeof description !== 'string' || !description.trim()) return res.status(400).json({ error: 'Enter a case title and description.' });
    await new Promise(resolve => setTimeout(resolve, 1500));

    const aiData = {
      category: "Civil Dispute", 
      urgency: "HIGH"            
    };

    const newCase = await prisma.case.create({
      data: {
        title,
        description,
        category: aiData.category,
        urgency: aiData.urgency,
        userId: req.user.id
      }
    });

    res.status(201).json(newCase);
  } catch (error) {
    res.status(500).json({ error: "Failed to create case" });
  }
});

// GET: Fetch all PENDING cases
router.get('/pending', requireLawyer, async (req, res) => {
  if (!req.lawyer.isVerified || req.lawyer.strikes >= 3) {
    return res.status(403).json({ error: 'Only approved lawyers can view marketplace cases.' });
  }
  try {
    const pendingCases = await prisma.case.findMany({
      where: { status: 'PENDING' },
      select: { id: true, title: true, description: true, category: true, urgency: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
    });
    res.status(200).json(pendingCases);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch pending cases" });
  }
});

// PUT: Assign a case to a lawyer
router.put('/:id/assign', requireLawyer, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
      return res.status(400).json({ error: 'Invalid case ID.' });
    }
    if (!req.lawyer.isVerified || req.lawyer.strikes >= 3) {
      return res.status(403).json({ error: 'Only approved lawyers can accept cases.' });
    }

    const updatedCase = await prisma.case.update({
      where: { id, status: 'PENDING', lawyerId: null },
      include: { user: { select: { name: true } } },
      data: {
        lawyerId: req.user.id,
        status: 'ASSIGNED'
      }
    });

    res.status(200).json(updatedCase);
  } catch (error) {
    if (error.code === 'P2025') return res.status(409).json({ error: "This case is no longer available." });
    res.status(500).json({ error: "Failed to assign case" });
  }
});

// GET: Fetch all cases for a specific user
router.get('/user/:userId', async (req, res) => {
  if (Number(req.params.userId) !== req.user.id) return res.sendStatus(403);
  try {
    const userCases = await prisma.case.findMany({
      where: { userId: parseInt(req.params.userId) },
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

// --- DOCUMENT VAULT ROUTES ---

// POST: Upload a document
router.post('/:id/documents', async (req, res) => {
  try {
    const { id } = req.params;
    const { fileName, fileType, fileData } = req.body ?? {};
    const allowed = await prisma.case.findUnique({ where: { id: Number(id), userId: req.user.id, status: { not: 'RESOLVED' } }, select: { id: true } });
    if (!allowed) return res.sendStatus(404);
    if (typeof fileName !== 'string' || !fileName.trim() || typeof fileType !== 'string' ||
        typeof fileData !== 'string' || !/^data:[^,;]*;base64,[A-Za-z0-9+/]+={0,2}$/.test(fileData)) return res.sendStatus(400);
    const document = await prisma.document.create({
      data: {
        fileName, fileType, fileData,
        caseId: parseInt(id),
        uploadedBy: req.user.id
      }
    });
    res.status(201).json(document);
  } catch (error) {
    res.status(500).json({ error: "Failed to upload" });
  }
});

// GET: Fetch document list (No heavy data)
router.get('/:id/documents', async (req, res) => {
  try {
    const documents = await prisma.document.findMany({
      where: { caseId: Number(req.params.id), case: member(req.user.id) },
      select: { id: true, fileName: true, fileType: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
    });
    res.json(documents);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch document list" });
  }
});

// ADDED: Fetch single document data (For downloading/viewing)
router.get('/documents/view/:docId', async (req, res) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: Number(req.params.docId), case: member(req.user.id) }
    });
    if (!doc) return res.status(404).json({ error: "File not found" });
    res.json({ fileData: doc.fileData, fileType: doc.fileType, fileName: doc.fileName });
  } catch (error) {
    res.status(500).json({ error: "Failed to retrieve file content" });
  }
});

// ADDED: Delete document
router.delete('/documents/:docId', async (req, res) => {
  try {
    const { count } = await prisma.document.deleteMany({
      where: { id: Number(req.params.docId), case: { userId: req.user.id, status: { not: 'RESOLVED' } } },
    });
    if (!count) return res.sendStatus(404);
    res.json({ message: "Document deleted" });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete document" });
  }
});

// POST: Resolve and Rate a Case
router.post('/:caseId/resolve', async (req, res) => {
  const caseId = Number(req.params.caseId);
  const { rating } = req.body;
  if (!Number.isSafeInteger(caseId) || caseId < 1 || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "A valid case and a rating from 1 to 5 are required." });
  }

  try {
    const updatedCase = await prisma.$transaction(async (tx) => {
      const resolved = await tx.case.update({
        where: { id: caseId, userId: req.user.id, status: 'ASSIGNED', lawyerId: { not: null } },
        data: { status: 'RESOLVED' }
      });

      const updated = await tx.$executeRaw`
        UPDATE "LawyerProfile"
        SET "rating" = ("rating" * "reviewCount" + ${rating}) / ("reviewCount" + 1),
            "reviewCount" = "reviewCount" + 1
        WHERE "userId" = ${resolved.lawyerId}
      `;
      if (updated !== 1) throw new Error("Assigned lawyer profile is missing");
      return resolved;
    });

    res.json({ message: "Case resolved and lawyer rated successfully!", case: updatedCase });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(409).json({ error: "Only an assigned case can be resolved." });
    }
    console.error("Resolution error:", error);
    res.status(500).json({ error: "Failed to resolve case" });
  }
});
module.exports = router;