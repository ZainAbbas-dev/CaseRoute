require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const registerChat = require('./chat');

const app = express();
const server = http.createServer(app);

// UPDATED SOCKET.IO CORS
// Allowing both local development and your live Vercel frontend
const io = new Server(server, {
  cors: { 
    origin: [
      "http://localhost:3000", 
      "https://case-route.vercel.app",
      process.env.FRONTEND_URL
    ].filter(Boolean),
    methods: ["GET", "POST"] 
  }
});

// Standard Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

registerChat(app, io);

// Standard Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/cases', require('./routes/cases'));
app.use('/api/workflow', require('./routes/workflow'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/lawyer', require('./routes/lawyer')); 

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});