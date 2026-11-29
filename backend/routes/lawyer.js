const express = require('express');
const prisma = require('../db');
const { requireUser, requireLawyer } = require('../middleware/auth');

const router = express.Router();
router.use(requireUser, requireLawyer);

router.get('/verification', async (req, res, next) => {
  try {
    const lawyer = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { isVerified: true, verificationRejectedAt: true, strikes: true, lawyerProfile: { select: { suspendedAt: true } } },
    });
    if (!lawyer) return res.status(403).json({ error: 'Lawyer access required.' });
    const status = lawyer.strikes >= 3 ? 'banned'
      : lawyer.lawyerProfile?.suspendedAt ? 'suspended'
      : lawyer.isVerified ? 'approved'
      : lawyer.verificationRejectedAt ? 'rejected' : 'pending';
    const review = await prisma.verificationRecord.findFirst({
      where: { lawyerId: req.user.id }, orderBy: { id: 'desc' }, select: { reason: true, decidedAt: true },
    });
    res.json({ status, review });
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
  const { experience, profileImage, barIdImageUrl, available } = req.body ?? {};
  const extra = {};
  for (const [key, max] of Object.entries({ qualifications: 400, licenseNumber: 100, jurisdiction: 100, biography: 2000 })) {
    const value = req.body?.[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.trim().length > max) return res.status(400).json({ error: `Invalid ${key}.` });
    extra[key] = value.trim();
  }
  if (available !== undefined && typeof available !== 'boolean') return res.status(400).json({ error: 'Invalid availability.' });
  if (available !== undefined) extra.available = available;
  const specialization = typeof req.body?.specialization === 'string' ? req.body.specialization.trim() : '';
  const location = typeof req.body?.location === 'string' ? req.body.location.trim() : '';
  if (!specialization || specialization.length > 100 || !location || location.length > 100 ||
      !Number.isInteger(experience) || experience < 0 || experience > 80 ||
      !validImage(profileImage) || !validImage(barIdImageUrl)) {
    return res.status(400).json({ error: 'Enter a specialization, city, and 0–80 years of experience. Images must be JPEG, PNG, or WebP and at most 1 MB.' });
  }

  try {
    const userId = req.user.id;
    const fields = { specialization, location, experience, ...extra };
    if (profileImage !== undefined) fields.profileImage = profileImage;
    if (barIdImageUrl) fields.barIdImageUrl = barIdImageUrl;

    const profile = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const result = await tx.lawyerProfile.upsert({
        where: { userId },
        update: fields,
        create: { userId, ...fields },
      });
      if (barIdImageUrl) {
        if (!result.licenseNumber || !result.qualifications || !result.jurisdiction) {
          throw Object.assign(new Error('Enter your license number, qualifications, and jurisdiction before submitting credentials.'), { status: 400 });
        }
        await tx.user.update({
          where: { id: userId }, data: { isVerified: false, verificationRejectedAt: null }, select: { id: true },
        });
        await tx.verificationRecord.updateMany({
          where: { lawyerId: userId, decision: 'PENDING' },
          data: { decision: 'REJECTED', reason: 'Superseded by updated credentials', decidedAt: new Date() },
        });
        await tx.verificationRecord.create({ data: { lawyerId: userId } });
      }
      return result;
    });
    res.json(profile);
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ error: error.message });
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
