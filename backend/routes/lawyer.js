const express = require('express');
const router = express.Router();
const prisma = require('../db');
const { requireUser } = require('../middleware/auth');

router.get('/verification', requireUser, async (req, res, next) => {
  try {
    const lawyer = await prisma.user.findUnique({
      where: { id: req.user.id, role: 'LAWYER' },
      select: { isVerified: true, verificationRejectedAt: true, strikes: true },
    });
    if (!lawyer) return res.status(403).json({ error: 'Lawyer access required.' });
    const status = lawyer.strikes >= 3 ? 'banned'
      : lawyer.isVerified ? 'approved'
      : lawyer.verificationRejectedAt ? 'rejected' : 'pending';
    res.json({ status });
  } catch (error) {
    next(error);
  }
});


// PUT: Update Lawyer Professional Profile
router.put('/profile/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { specialization, experience, location, profileImage } = req.body;

    const profile = await prisma.lawyerProfile.upsert({
      where: { userId: parseInt(userId) },
      update: {
        specialization,
        experience: parseInt(experience),
        location,
        profileImage, // Stores the Base64 image string
      },
      create: {
        userId: parseInt(userId),
        specialization,
        experience: parseInt(experience),
        location,
        profileImage,
      },
    });

    res.json(profile);
  } catch (error) {
    console.error("Profile update error:", error);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

router.get('/profile/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const profile = await prisma.lawyerProfile.findUnique({
      where: { userId: parseInt(userId) }
    });
    res.json(profile);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

module.exports = router; 