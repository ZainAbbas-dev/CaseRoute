const express = require('express');
const prisma = require('../db');
const { requireUser, requireLawyer } = require('../middleware/auth');

const router = express.Router();
router.use(requireUser, requireLawyer);

router.get('/verification', async (req, res, next) => {
  try {
    const lawyer = await prisma.user.findUnique({
      where: { id: req.user.id },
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

router.use('/profile/:userId', (req, res, next) => {
  if (Number(req.params.userId) !== req.user.id || req.lawyer.strikes >= 3) {
    return res.status(403).json({ error: 'You do not have access to this profile.' });
  }
  next();
});

function validImage(value) {
  return value === undefined || value === '' || (
    typeof value === 'string' && value.length <= 1398200 &&
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}

router.put('/profile/:userId', async (req, res, next) => {
  const { experience, profileImage, barIdImageUrl } = req.body;
  const specialization = typeof req.body.specialization === 'string' ? req.body.specialization.trim() : '';
  const location = typeof req.body.location === 'string' ? req.body.location.trim() : '';
  if (!specialization || specialization.length > 100 || !location || location.length > 100 ||
      !Number.isInteger(experience) || experience < 0 || experience > 80 ||
      !validImage(profileImage) || !validImage(barIdImageUrl)) {
    return res.status(400).json({ error: 'Enter a specialization, city, and 0–80 years of experience. Images must be JPEG, PNG, or WebP and at most 1 MB.' });
  }

  try {
    const userId = req.user.id;
    const fields = { specialization, location, experience };
    if (profileImage !== undefined) fields.profileImage = profileImage;
    if (barIdImageUrl) fields.barIdImageUrl = barIdImageUrl;

    const profile = await prisma.$transaction(async (tx) => {
      const result = await tx.lawyerProfile.upsert({
        where: { userId },
        update: fields,
        create: { userId, ...fields },
      });
      if (barIdImageUrl) {
        await tx.user.updateMany({
          where: { id: userId, isVerified: false, verificationRejectedAt: { not: null } },
          data: { verificationRejectedAt: null },
        });
      }
      return result;
    });
    res.json(profile);
  } catch (error) {
    next(error);
  }
});

router.get('/profile/:userId', async (req, res, next) => {
  try {
    const profile = await prisma.lawyerProfile.findUnique({ where: { userId: req.user.id } });
    res.json(profile);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
