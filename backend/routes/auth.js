const express = require('express');
const prisma = require('../db');
const bcrypt = require('bcryptjs');
const { createSession, digest } = require('../services/session');
const { requireSession } = require('../middleware/auth');
const { authMailConfig, sendAuthMail } = require('../services/auth-mail');
const crypto = require('crypto');
const { normalizeEmail, validEmail, validName, validPassword } = require('../services/validation');

const router = express.Router();

// Keep account responses separate from password and recovery data.
const accountFields = {
  id: true, name: true, email: true, role: true, avatar: true, isVerified: true, strikes: true, emailVerifiedAt: true,
};

// REGISTER ROUTE
router.post('/register', async (req, res) => {
  const { name, password, role } = req.body ?? {};
  const email = normalizeEmail(req.body?.email);
  if (!validName(name)) return res.status(400).json({ error: 'Enter your full name using 2–120 characters.' });
  if (!validEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!validPassword(password)) return res.status(400).json({ error: 'Use a password of at least eight characters and at most 72 bytes.' });

  try {
    const normalizedRole = role || 'USER';
    if (!['USER', 'LAWYER'].includes(normalizedRole)) {
      return res.status(400).json({ error: "Choose a valid account role." });
    }

    const hashedPassword = await bcrypt.hash(password, 8);
    
    const user = await prisma.$transaction(async (tx) => {
      const account = await tx.user.create({
        data: { name: name.trim(), email, password: hashedPassword, role: normalizedRole },
        select: accountFields,
      });
      if (normalizedRole === 'LAWYER') {
        await tx.lawyerProfile.create({
          data: { userId: account.id, specialization: 'General', experience: 0 },
        });
      }
      return account;
    });

    const token = await createSession(user.id);

    res.status(201).json({
      message: "Registration successful!",
      token,
      user
    });
  } catch (error) {
    console.error("Registration Error:", error);
    if (error.code === 'P2002') {
      return res.status(409).json({ error: "An account with this email already exists" });
    }
    res.status(500).json({ error: "Server error during registration" });
  }
});

// LOGIN ROUTE
router.post('/login', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  if (!validEmail(email) || typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: 'Enter a valid email address and password.' });
  }

  try {
    const account = await prisma.user.findUnique({
      where: { email },
      select: { ...accountFields, password: true },
    });

    if (!account) return res.status(401).json({ error: "Invalid credentials" });

    const { password: passwordHash, ...user } = account;
    const isMatch = await bcrypt.compare(password, passwordHash);
    if (!isMatch) return res.status(401).json({ error: "Invalid credentials" });
    if (user.role === 'LAWYER' && user.strikes >= 3) {
      return res.status(403).json({ error: "This lawyer account is banned." });
    }

    const token = await createSession(user.id);

    res.json({ token, user });
  } catch (error) {
    console.error("Login failed:", error.code || error.name);
    res.status(500).json({ error: "Server error" });
  }
});

// FORGOT PASSWORD ROUTE (API APPROACH)
router.post('/forgot-password', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!validEmail(email)) {
    return res.status(400).json({ error: "Enter a valid account email address." });
  }

  const mail = authMailConfig();
  if (mail.invalid.length) {
    return res.status(503).json({ error: "Password reset is currently unavailable." });
  }
  const resetLink = new URL('/reset-password', mail.origin);

  const confirmation = { message: "If an account exists, a password reset email will be sent." };
  try {
    const user = await prisma.user.findUnique({
      where: { email: email.trim() },
      select: { id: true, email: true },
    });
    if (!user) return res.json(confirmation);

    const token = crypto.randomBytes(32).toString('hex');
    const resetToken = crypto.createHash('sha256').update(token).digest('hex');
    const resetTokenExpiry = new Date(Date.now() + 3600000);
    resetLink.searchParams.set('token', token);

    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetTokenExpiry },
      select: { id: true },
    });

    try {
      await sendAuthMail(mail, {
        to: user.email,
        subject: "Password Reset Request - CaseRoute",
        text: `Reset your CaseRoute password:\n${resetLink.href}\n\nThis link expires in one hour. If you did not request this, ignore this email.`,
        html: `
        <div style="font-family: Arial, sans-serif; text-align: center; padding: 20px;">
          <h2>CaseRoute Password Reset</h2>
          <p>You requested to reset your password. Click the button below to set a new password:</p>
          <a href="${resetLink}" style="background-color: #063e49; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; display: inline-block; margin: 15px 0;">Reset Password</a>
          <p style="color: #000; font-size: 12px;">The link expires in 1 hour.</p>
        </div>
      `,
      });
    } catch (error) {
      await prisma.user.updateMany({
        where: { id: user.id, resetToken },
        data: { resetToken: null, resetTokenExpiry: null },
      });
      const status = Number.isInteger(error?.statusCode) ? error.statusCode : 'unavailable';
      const reason = mail.provider === 'brevo' && error?.reason ? `, reason: ${error.reason}` : '';
      console.warn(`Password reset delivery failed (${mail.provider}). Provider status: ${status}${reason}`);
    }
    res.json(confirmation);

  } catch (error) {
    console.error("Forgot password error:", error);
    res.status(500).json({ error: "Server error during forgot password" });
  }
});

// RESET PASSWORD ROUTE
router.post('/reset-password', async (req, res) => {
  const { token, newPassword } = req.body ?? {};

  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) ||
      !validPassword(newPassword)) {
    return res.status(400).json({ error: "Use a valid reset link and a password between 8 characters and 72 bytes." });
  }

  try {
    const hashedPassword = await bcrypt.hash(newPassword, 8);
    const count = await prisma.$transaction(async (tx) => {
      const account = await tx.user.findFirst({
        where: { resetToken: { in: [digest(token), token] }, resetTokenExpiry: { gt: new Date() } },
        select: { id: true },
      });
      if (!account) return 0;
      const { count } = await tx.user.updateMany({
        where: {
          id: account.id,
          resetToken: { in: [digest(token), token] },
          resetTokenExpiry: { gt: new Date() },
        },
        data: { password: hashedPassword, resetToken: null, resetTokenExpiry: null },
      });
      if (count) await tx.session.deleteMany({ where: { userId: account.id } });
      return count;
    });
    if (count !== 1) {
      return res.status(400).json({ error: "Invalid or expired reset token. Please request a new link." });
    }

    res.status(200).json({ message: "Password has been reset successfully!" });
  } catch (error) {
    console.error("Reset password error:", error);
    res.status(500).json({ error: "Server error during password reset" });
  }
});

router.get('/session', requireSession, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: accountFields });
    res.json({ user });
  } catch (error) { next(error); }
});

router.patch('/account', requireSession, async (req, res, next) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!validName(name)) return res.status(400).json({ error: 'Enter your full name using 2–120 characters.' });
  const avatar = req.body?.avatar;
  if (avatar !== undefined && avatar !== null && !require('../services/avatar').validAvatar(avatar)) {
    return res.status(400).json({ error: 'Choose a valid PNG, JPEG or WebP photo, up to 1 MB.' });
  }
  try {
    const user = await prisma.user.update({
      where: { id: req.user.id }, data: { name, ...(avatar !== undefined ? { avatar } : {}) }, select: accountFields,
    });
    res.json({ user });
  } catch (error) { next(error); }
});

router.post('/logout', requireSession, async (req, res, next) => {
  try {
    await prisma.session.deleteMany({ where: { id: req.user.sessionId } });
    res.sendStatus(204);
  } catch (error) { next(error); }
});

router.post('/verification/send', requireSession, async (req, res, next) => {
  if (req.user.emailVerifiedAt) return res.sendStatus(204);
  try {
    const mail = authMailConfig();
    if (mail.invalid.length) {
      return res.status(503).json({ error: 'Verification email is unavailable.' });
    }
    const link = new URL('/verify-email', mail.origin);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user.id }, select: { email: true } });
    const token = crypto.randomBytes(32).toString('hex');
    const code = digest(token);
    const expiresAt = new Date(Date.now() + 3600000);
    const retryThreshold = new Date(expiresAt.getTime() - 60000);
    const updated = await prisma.$executeRaw`
      INSERT INTO "EmailVerification" ("userId", digest, "expiresAt")
      VALUES (${req.user.id}, ${code}, ${expiresAt})
      ON CONFLICT ("userId") DO UPDATE SET digest = EXCLUDED.digest, "expiresAt" = EXCLUDED."expiresAt"
      WHERE "EmailVerification"."expiresAt" <= ${retryThreshold}
    `;
    if (!updated) return res.status(429).json({ error: 'Wait one minute before requesting another email.' });
    link.searchParams.set('token', token);
    try {
      await sendAuthMail(mail, {
        to: user.email, subject: 'Verify your CaseRoute email', text: link.href,
      });
    } catch (error) {
      const providerStatus = Number.isInteger(error?.statusCode) ? error.statusCode : 'unavailable';
      const reason = mail.provider === 'brevo' && error?.reason ? `, reason: ${error.reason}` : '';
      console.warn(`Verification email delivery failed (${mail.provider}). Provider status: ${providerStatus}${reason}`);
      await prisma.emailVerification.deleteMany({ where: { userId: req.user.id, digest: code } });
      return res.status(502).json({ error: 'Could not send verification email.' });
    }
    console.info(`Verification email accepted by provider (${mail.provider}).`);
    res.sendStatus(204);
  } catch (error) { next(error); }
});

router.post('/verification/confirm', async (req, res, next) => {
  const token = req.body?.token;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({ error: 'Invalid verification link.' });
  try {
    const verified = await prisma.$transaction(async (tx) => {
      const link = await tx.emailVerification.findUnique({ where: { digest: digest(token) } });
      if (!link) return false;
      const result = await tx.emailVerification.deleteMany({ where: { userId: link.userId, digest: link.digest, expiresAt: { gt: new Date() } } });
      if (!result.count) return false;
      await tx.user.update({ where: { id: link.userId }, data: { emailVerifiedAt: new Date() }, select: { id: true } });
      return true;
    });
    if (!verified) return res.status(400).json({ error: 'Invalid or expired verification link.' });
    res.sendStatus(204);
  } catch (error) { next(error); }
});

module.exports = router;
