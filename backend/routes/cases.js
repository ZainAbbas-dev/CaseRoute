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
    const allowed = await prisma.case.findUnique({ where: { id: Number(id), userId: req.user.id, status: { notIn: ['RESOLVED', 'CLOSED', 'CANCELLED'] } }, select: { id: true } });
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
      where: { id: Number(req.params.docId), case: { userId: req.user.id, status: { notIn: ['RESOLVED', 'CLOSED', 'CANCELLED'] } } },
    });
    if (!count) return res.sendStatus(404);
    res.json({ message: "Document deleted" });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete document" });
  }
});

module.exports = router;
