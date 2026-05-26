import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { randomUUID } from 'crypto';
import { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { SERVER, CLIENT, ADMIN } from './protocol.js';

dotenv.config();

const PORT = process.env.PORT || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const clients = new Map();
const queue = [];
const admins = new Set();

const send = (ws, type, payload = {}) => {
  ws.send(JSON.stringify({ type, payload }));
};

const broadcastToAdmins = (type, payload) => {
  for (const ws of admins) send(ws, type, payload);
};

const removeFromQueue = (id) => {
  const i = queue.indexOf(id);
  if (i !== -1) queue.splice(i, 1);
};

const tryPair = (id) => {
  const otherId = queue.find((qid) => qid !== id);
  if (!otherId) {
    queue.push(id);
    return send(clients.get(id).ws, SERVER.QUEUED);
  }
  removeFromQueue(otherId);
  const a = clients.get(id);
  const b = clients.get(otherId);
  a.partnerId = otherId;
  b.partnerId = id;
  send(a.ws, SERVER.PAIRED, { partnerNickname: b.nickname });
  send(b.ws, SERVER.PAIRED, { partnerNickname: a.nickname });
  broadcastToAdmins(ADMIN.PAIR_FORMED, {
    a: { id, nickname: a.nickname },
    b: { id: otherId, nickname: b.nickname },
  });
};

const unpair = (id, reason) => {
  const me = clients.get(id);
  if (!me?.partnerId) return;
  const partner = clients.get(me.partnerId);
  const partnerId = me.partnerId;
  me.partnerId = null;
  if (partner) {
    partner.partnerId = null;
    send(partner.ws, SERVER.PARTNER_LEFT, { reason });
  }
  broadcastToAdmins(ADMIN.PAIR_ENDED, { aId: id, bId: partnerId, reason });
};

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

app.get('/', (req, res) => res.json({ success: true, data: { message: 'Chat Server is running' } }));

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== process.env.ADMIN_PASSWORD) {
    return res.json({ success: false, error: 'Invalid password' });
  }
  const token = jwt.sign({ role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.json({ success: true, data: { token } });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
const adminWss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/ws') {
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  } else if (pathname === '/ws/admin') {
    adminWss.handleUpgrade(req, socket, head, (ws) => adminWss.emit('connection', ws, req));
  } else {
    socket.destroy();
  }
});

adminWss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  const token = url.searchParams.get('token');
  jwt.verify(token, process.env.JWT_SECRET);

  admins.add(ws);
  console.log('Admin connected. Total admins:', admins.size);

  const snapshot = {
    users: [...clients.entries()].map(([id, c]) => ({
      id,
      nickname: c.nickname,
      partnerId: c.partnerId,
      location: c.location,
      status: c.partnerId ? 'paired' : (queue.includes(id) ? 'queued' : 'idle'),
    })),
  };
  send(ws, ADMIN.SNAPSHOT, snapshot);

  ws.on('close', () => {
    admins.delete(ws);
    console.log('Admin disconnected.');
  });

  ws.on('error', () => admins.delete(ws));
});

wss.on('connection', (ws) => {
  const id = randomUUID();
  clients.set(id, { ws, nickname: null, partnerId: null, location: null });
  console.log('Connected:', id);

  ws.on('message', (data) => {
    const msg = JSON.parse(data.toString());
    const me = clients.get(id);

    switch (msg.type) {
      case CLIENT.JOIN: {
        me.nickname = msg.payload?.nickname || 'Anonymous';
        me.location = msg.payload?.location || null;
        tryPair(id);
        broadcastToAdmins(ADMIN.USER_JOINED, {
          id,
          nickname: me.nickname,
          location: me.location,
          partnerId: me.partnerId,
        });
        break;
      }

      case CLIENT.CHAT: {
        const partner = clients.get(me.partnerId);
        if (partner) {
          send(partner.ws, SERVER.CHAT, { text: msg.payload?.text, from: me.nickname });
          broadcastToAdmins(ADMIN.CHAT_MESSAGE, {
            from: me.nickname,
            to: partner.nickname,
            fromId: id,
            toId: me.partnerId,
            text: msg.payload?.text,
          });
        }
        break;
      }

      case CLIENT.TYPING: {
        const partner = clients.get(me.partnerId);
        if (partner) send(partner.ws, SERVER.TYPING, { isTyping: !!msg.payload?.isTyping });
        break;
      }

      case CLIENT.SKIP:
        unpair(id, 'skipped');
        tryPair(id);
        break;

      case CLIENT.LEAVE:
        unpair(id, 'disconnected');
        removeFromQueue(id);
        break;
    }
  });

  ws.on('close', () => {
    unpair(id, 'disconnected');
    removeFromQueue(id);
    clients.delete(id);
    broadcastToAdmins(ADMIN.USER_LEFT, { id });
    console.log('Disconnected:', id);
  });

  ws.on('error', () => {});
});

server.listen(PORT, () => {
  console.log(`HTTP server: http://localhost:${PORT}`);
  console.log(`WebSocket:   ws://localhost:${PORT}/ws`);
});