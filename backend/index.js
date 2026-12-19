require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const registerChat = require('./chat');
const { authMailConfig } = require('./services/auth-mail');
const assistantRoutes = require('./routes/assistant');

const app = express();
const server = http.createServer(app);

const origins = new Set(['http://localhost:3000', 'https://case-route.vercel.app', process.env.FRONTEND_URL].filter(Boolean));
function allowedOrigin(origin, callback) {
  // Vercel deployment URLs are scoped to this project's existing owner.
  // Do not allow arbitrary *.vercel.app origins.
  const ownedDeployment = typeof origin === 'string' &&
    /^https:\/\/case-route-[a-z0-9]+-iamzainabbass-gmailcoms-projects\.vercel\.app$/.test(origin);
  callback(null, !origin || origins.has(origin) || ownedDeployment);
}

const io = new Server(server, {
  cors: { origin: allowedOrigin, methods: ['GET', 'POST'] },
  allowRequest: (req, callback) => allowedOrigin(req.headers.origin, callback),
});
app.set('io', io);

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});
app.use(cors({ origin: allowedOrigin }));
app.get('/healthz', (_, res) => res.json({ ok: true }));
app.get('/readyz', async (_, res) => {
  try {
    await require('./db').$queryRaw`
      SELECT
        (SELECT "emailVerifiedAt" FROM "User" LIMIT 1),
        (SELECT "storageState" FROM "Document" LIMIT 1),
        (SELECT id FROM "Session" LIMIT 1),
        (SELECT "userId" FROM "AssistantQuota" LIMIT 1)
    `;
    res.json({ ok: true });
  } catch { res.status(503).json({ ok: false }); }
});
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

registerChat(app, io);

// Standard Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/cases', require('./routes/cases'));
app.use('/api/documents', require('./routes/documents'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/assistant', assistantRoutes);
app.use('/api/workflow', require('./routes/workflow'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/lawyer', require('./routes/lawyer')); 

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
  if (status >= 500) console.error('Request failed:', error.code || error.name);
  res.status(status).json({ error: status !== 500 ? error.message : 'The request could not be completed.' });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  const { invalid, provider } = authMailConfig();
  if (invalid.length) console.warn(`Auth email unavailable. Check settings: ${invalid.join(', ')}`);
  else console.info(`Auth email configured (${provider}).`);
  const missingAssistant = assistantRoutes.missingAssistantSettings();
  if (missingAssistant.length) console.warn(`Legal assistant unavailable. Check settings: ${missingAssistant.join(', ')}`);
});
