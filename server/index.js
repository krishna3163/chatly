import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import connectDB from './config/db.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import chatsRoutes from './routes/chats.js';
import messagesRoutes from './routes/messages.js';
import momentsRoutes from './routes/moments.js';
import shopRoutes from './routes/shop.js';
import postsRoutes from './routes/posts.js';
import User from './models/User.js';
import Message from './models/Message.js';
import Chat from './models/Chat.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

connectDB();

const app = express();
const server = http.createServer(app);

const corsOptions = {
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/chats', chatsRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/moments', momentsRoutes);
app.use('/api/shop', shopRoutes);
app.use('/api/posts', postsRoutes);

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', uptime: process.uptime() });
});

const io = new Server(server, {
  cors: corsOptions,
  pingTimeout: 60000,
});

export const onlineUsers = new Map();

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  socket.on('setup', async (userData) => {
    if (userData && userData._id) {
      socket.join(userData._id);
      onlineUsers.set(userData._id, socket.id);
      socket.userId = userData._id;

      try {
        await User.findByIdAndUpdate(userData._id, {
          onlineStatus: 'online',
          lastSeen: new Date(),
        });
      } catch (error) {
        console.error('Error updating user online status:', error);
      }

      socket.emit('connected');
      socket.broadcast.emit('user_online', userData._id);
      console.log(`User ${userData._id} setup socket session`);
    }
  });

  socket.on('join_chat', (room) => {
    socket.join(room);
    console.log(`User joined room: ${room}`);
  });

  socket.on('typing', ({ chatId, userId, userName }) => {
    socket.to(chatId).emit('user_typing', { chatId, userId, userName });
  });

  socket.on('stop_typing', ({ chatId, userId }) => {
    socket.to(chatId).emit('user_stop_typing', { chatId, userId });
  });

  socket.on('new_message', (newMessageReceived) => {
    const chat = newMessageReceived?.chat;
    const chatId = chat?._id || chat || newMessageReceived?.conversationId;
    if (!chatId) return console.log('chatId not defined');

    socket.to(chatId).emit('message_received', newMessageReceived);
  });

  socket.on('message_delivered', async ({ messageId, chatId, userId }) => {
    try {
      await Message.findByIdAndUpdate(messageId, {
        $addToSet: { deliveredTo: userId },
      });
      socket.to(chatId).emit('message_delivered', { messageId, userId });
    } catch (error) {
      console.error('Error updating delivery status:', error);
    }
  });

  socket.on('message_read', async ({ chatId, userId }) => {
    try {
      await Message.updateMany(
        { chat: chatId, readBy: { $ne: userId } },
        { $addToSet: { readBy: userId, deliveredTo: userId } }
      );

      const chatDoc = await Chat.findById(chatId);
      if (chatDoc && chatDoc.unreadCount) {
        chatDoc.unreadCount.set(userId.toString(), 0);
        await chatDoc.save();
      }

      socket.to(chatId).emit('message_read', {
        chatId,
        userId,
        readAt: new Date(),
      });
    } catch (error) {
      console.error('Error updating read status:', error);
    }
  });

  socket.on('message_edited', ({ chatId, messageId, content, editedAt }) => {
    socket.to(chatId).emit('message_edited', { messageId, content, editedAt });
  });

  socket.on('message_deleted', ({ chatId, messageId, deleteType }) => {
    socket.to(chatId).emit('message_deleted', { messageId, deleteType });
  });

  socket.on('reaction_added', ({ chatId, messageId, userId, emoji, reactions }) => {
    socket.to(chatId).emit('reaction_added', { messageId, userId, emoji, reactions });
  });

  socket.on('reaction_removed', ({ chatId, messageId, userId, reactions }) => {
    socket.to(chatId).emit('reaction_removed', { messageId, userId, reactions });
  });

  socket.on('call_user', ({ to, from, signalData, type }) => {
    const recipientSocketId = onlineUsers.get(to);
    if (recipientSocketId) {
      socket.to(recipientSocketId).emit('call_user', { from, signalData, type });
    } else {
      socket.emit('call_recipient_offline');
    }
  });

  socket.on('answer_call', ({ to, signal }) => {
    const callerSocketId = onlineUsers.get(to);
    if (callerSocketId) {
      socket.to(callerSocketId).emit('call_accepted', { signal });
    }
  });

  socket.on('ice_candidate', ({ to, candidate }) => {
    const recipientSocketId = onlineUsers.get(to);
    if (recipientSocketId) {
      socket.to(recipientSocketId).emit('ice_candidate', { candidate });
    }
  });

  socket.on('reject_call', ({ to }) => {
    const callerSocketId = onlineUsers.get(to);
    if (callerSocketId) {
      socket.to(callerSocketId).emit('call_rejected');
    }
  });

  socket.on('end_call', ({ to }) => {
    const recipientSocketId = onlineUsers.get(to);
    if (recipientSocketId) {
      socket.to(recipientSocketId).emit('call_ended');
    }
  });

  socket.on('disconnect', async () => {
    console.log(`Socket disconnected: ${socket.id}`);
    const userId = socket.userId;

    if (userId) {
      onlineUsers.delete(userId);
      const lastSeen = new Date();

      try {
        await User.findByIdAndUpdate(userId, {
          onlineStatus: 'offline',
          lastSeen,
        });
      } catch (error) {
        console.error('Error updating user offline status:', error);
      }

      socket.broadcast.emit('user_offline', { userId, lastSeen });
      console.log(`User ${userId} went offline`);
    } else {
      for (const [uid, socketId] of onlineUsers.entries()) {
        if (socketId === socket.id) {
          onlineUsers.delete(uid);
          socket.broadcast.emit('user_offline', { userId: uid, lastSeen: new Date() });
          console.log(`User ${uid} went offline (fallback)`);
          break;
        }
      }
    }
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
          onlineStatus: 'offline',
