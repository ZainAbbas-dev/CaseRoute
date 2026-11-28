const express = require('express');
const prisma = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { Resend } = require('resend'); 

const router = express.Router();

// Auth can serve existing accounts while the separate lawyer-review migration rolls out.
const accountFields = {
  id: true, name: true, email: true, role: true, isVerified: true, strikes: true,
};

// REGISTER ROUTE
router.post('/register', async (req, res) => {
  const { name, email, password, role } = req.body;

  try {
    const normalizedRole = role || 'USER';
    if (!['USER', 'LAWYER'].includes(normalizedRole)) {
      return res.status(400).json({ error: "Choose a valid account role." });
    }

    const hashedPassword = await bcrypt.hash(password, 8);
    
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: normalizedRole,
      },
      select: accountFields,
    });

    if (normalizedRole === 'LAWYER') {
      await prisma.lawyerProfile.create({
        data: {
          userId: user.id,
          specialization: "General", 
          experience: 0,
        }
      });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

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
  const { email, password } = req.body;

  try {
    const account = await prisma.user.findUnique({
      where: { email },
      select: { ...accountFields, password: true },
    });

    if (!account) return res.status(404).json({ error: "User not found" });

    const { password: passwordHash, ...user } = account;
    const isMatch = await bcrypt.compare(password, passwordHash);
    if (!isMatch) return res.status(401).json({ error: "Invalid credentials" });
    if (user.role === 'LAWYER' && user.strikes >= 3) {
      return res.status(403).json({ error: "This lawyer account is banned." });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role }, 
      process.env.JWT_SECRET, 
      { expiresIn: '1d' }
    );

    res.json({ token, user });
  } catch (error) {
    console.error("Login failed:", error.code || error.name);
    res.status(500).json({ error: "Server error" });
  }
});

// FORGOT PASSWORD ROUTE (API APPROACH)
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (typeof email !== 'string' || !email.trim()) {
    return res.status(400).json({ error: "Enter your account email address." });
  }

  const { RESEND_API_KEY, RESEND_FROM_EMAIL, FRONTEND_URL } = process.env;
  let resetLink;
  try {
    resetLink = new URL('/reset-password', FRONTEND_URL);
  } catch {
    return res.status(503).json({ error: "Password reset is currently unavailable." });
  }
  if (!RESEND_API_KEY || !RESEND_FROM_EMAIL || !['http:', 'https:'].includes(resetLink.protocol)) {
    return res.status(503).json({ error: "Password reset is currently unavailable." });
  }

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

    const resend = new Resend(RESEND_API_KEY);
    let error;
    try {
      ({ error } = await resend.emails.send({
      from: RESEND_FROM_EMAIL,
      to: user.email,
      subject: "Password Reset Request - CaseRoute",
      html: `
        <div style="font-family: Arial, sans-serif; text-align: center; padding: 20px;">
          <h2>CaseRoute Password Reset</h2>
          <p>You requested to reset your password. Click the button below to set a new password:</p>
          <a href="${resetLink}" style="background-color: #0f172a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; display: inline-block; margin: 15px 0;">Reset Password</a>
          <p style="color: #64748b; font-size: 12px;">The link expires in 1 hour.</p>
        </div>
      `,
      }));
    } catch (sendError) {
      error = sendError;
    }
    if (error) {
      await prisma.user.updateMany({
        where: { id: user.id, resetToken },
        data: { resetToken: null, resetTokenExpiry: null },
      });
      console.error("Resend delivery request failed:", error.name);
    }
    res.json(confirmation);

  } catch (error) {
    console.error("Forgot password error:", error);
    res.status(500).json({ error: "Server error during forgot password" });
  }
});

// RESET PASSWORD ROUTE
router.post('/reset-password', async (req, res) => {
  const { token, newPassword } = req.body;

  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) ||
      typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword) > 72) {
    return res.status(400).json({ error: "Use a valid reset link and a password between 8 characters and 72 bytes." });
  }

  try {
    const hashedPassword = await bcrypt.hash(newPassword, 8);
    const { count } = await prisma.user.updateMany({
      where: {
        resetToken: { in: [crypto.createHash('sha256').update(token).digest('hex'), token] },
        resetTokenExpiry: { gt: new Date() },
      },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpiry: null,
      },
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

module.exports = router;