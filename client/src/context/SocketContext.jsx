import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState(new Set());
  const [lastSeenMap, setLastSeenMap] = useState({}); // { userId: Date }
  const [typingStatus, setTypingStatus] = useState({}); // { chatId: { userId: userName } }
  const [activeChatId, setActiveChatId] = useState(null);
  const activeChatIdRef = useRef(null);

  // Sync ref with state to prevent closure issues in socket callbacks
  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);

  // Request browser push notification permission on mount
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  // Synthesize a pleasant double-beep audio ping for notifications
  const playNotificationSound = useCallback(() => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      
      // Note 1 (D5)
      const osc1 = audioCtx.createOscillator();
      const gain1 = audioCtx.createGain();
      osc1.connect(gain1);
      gain1.connect(audioCtx.destination);
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, audioCtx.currentTime);
      gain1.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain1.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
      osc1.start(audioCtx.currentTime);
      osc1.stop(audioCtx.currentTime + 0.15);

      // Note 2 (A5) (slightly delayed)
      const osc2 = audioCtx.createOscillator();
      const gain2 = audioCtx.createGain();
      osc2.connect(gain2);
      gain2.connect(audioCtx.destination);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880.00, audioCtx.currentTime + 0.08);
      gain2.gain.setValueAtTime(0.12, audioCtx.currentTime + 0.08);
      gain2.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
      osc2.start(audioCtx.currentTime + 0.08);
      osc2.stop(audioCtx.currentTime + 0.3);
    } catch (error) {
      console.error('Audio play failed:', error);
    }
  }, []);

  const showBrowserNotification = useCallback((newMessage) => {
    if (!('Notification' in window)) return;

    if (Notification.permission === 'granted') {
      const title = newMessage.sender?.name || 'New Message';
      let body = newMessage.content;
      
      if (newMessage.type === 'image') body = '📷 Sent an image';
      else if (newMessage.type === 'video') body = '🎥 Sent a video';
      else if (newMessage.type === 'voice') body = '🎤 Sent a voice message';
      else if (newMessage.type === 'audio') body = '🎵 Sent an audio file';
      else if (newMessage.type === 'document') body = '📄 Sent a document';
      else if (newMessage.type === 'gif') body = 'Sent a GIF';
      else if (newMessage.type === 'sticker') body = 'Sent a sticker';
      else if (newMessage.type === 'location') body = '📍 Shared a location';

      const options = {
        body,
        icon: newMessage.sender?.avatar || '/favicon.ico',
        tag: `chat-${newMessage.chat?._id || newMessage.chat}`,
        renotify: true,
      };
      new Notification(title, options);
    }
  }, []);
  
  const { user } = useAuth();
  const socketUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  useEffect(() => {
    if (!user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    const newSocket = io(socketUrl, {
      transports: ['websocket'],
      upgrade: false,
    });

    setSocket(newSocket);

    newSocket.on('connect', () => {
      console.log('Socket connected to backend');
      newSocket.emit('setup', user);
    });

    // ── Online / Offline Presence ────────────────────────────────
    newSocket.on('user_online', (userId) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        next.add(userId);
        return next;
      });
    });

    newSocket.on('user_offline', (data) => {
      // Handle both old format (string) and new format (object with userId + lastSeen)
      const userId = typeof data === 'string' ? data : data?.userId;
      const lastSeen = typeof data === 'object' ? data?.lastSeen : null;

      setOnlineUsers((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });

      if (lastSeen) {
        setLastSeenMap((prev) => ({ ...prev, [userId]: lastSeen }));
      }
    });

    // ── Per-user Typing Events ───────────────────────────────────
    newSocket.on('user_typing', ({ chatId, userId, userName }) => {
      setTypingStatus((prev) => ({
        ...prev,
        [chatId]: { ...(prev[chatId] || {}), [userId]: userName || 'Someone' },
      }));
    });

    newSocket.on('user_stop_typing', ({ chatId, userId }) => {
      setTypingStatus((prev) => {
        const chatTyping = { ...(prev[chatId] || {}) };
        delete chatTyping[userId];
        return {
          ...prev,
          [chatId]: Object.keys(chatTyping).length > 0 ? chatTyping : undefined,
        };
      });
    });

    // Legacy typing event support (backward compat with old format)
    newSocket.on('typing', (chatId) => {
      setTypingStatus((prev) => ({
        ...prev,
        [chatId]: { _legacy: true },
      }));
    });

    newSocket.on('stop_typing', (chatId) => {
      setTypingStatus((prev) => ({
        ...prev,
        [chatId]: undefined,
      }));
    });

    // ── Central Notification Router ──────────────────────────────
    newSocket.on('message_received', (newMessage) => {
      const currentActiveChatId = activeChatIdRef.current;
      const msgChatId = newMessage.chat?._id || newMessage.chat;
      const isNotActiveChat = !currentActiveChatId || msgChatId !== currentActiveChatId;
      const isPageHidden = document.hidden;

      if (isNotActiveChat || isPageHidden) {
        playNotificationSound();
        showBrowserNotification(newMessage);
      }

      // Emit delivery receipt
      if (newMessage._id && user?._id) {
        newSocket.emit('message_delivered', {
          messageId: newMessage._id,
          chatId: msgChatId,
          userId: user._id,
        });
      }
    });

    return () => {
      newSocket.disconnect();
    };
  }, [user]);

  // ── Actions ──────────────────────────────────────────────────────

  // Join a specific chat room
  const joinChat = useCallback((chatId) => {
    if (socket) {
      socket.emit('join_chat', chatId);
    }
  }, [socket]);

  // Emit per-user typing indicator
  const emitTyping = useCallback((chatId) => {
    if (socket && user) {
      socket.emit('typing', { chatId, userId: user._id, userName: user.name });
    }
  }, [socket, user]);

  const emitStopTyping = useCallback((chatId) => {
    if (socket && user) {
      socket.emit('stop_typing', { chatId, userId: user._id });
    }
  }, [socket, user]);

  // Emit read receipt
  const emitMessageRead = useCallback((chatId) => {
    if (socket && user) {
      socket.emit('message_read', { chatId, userId: user._id });
    }
  }, [socket, user]);

  // Emit message edited
  const emitMessageEdited = useCallback((chatId, messageId, content, editedAt) => {
    if (socket) {
      socket.emit('message_edited', { chatId, messageId, content, editedAt });
    }
  }, [socket]);

  // Emit message deleted
  const emitMessageDeleted = useCallback((chatId, messageId, deleteType) => {
    if (socket) {
      socket.emit('message_deleted', { chatId, messageId, deleteType });
    }
  }, [socket]);

  // Emit reaction events
  const emitReactionAdded = useCallback((chatId, messageId, userId, emoji, reactions) => {
    if (socket) {
      socket.emit('reaction_added', { chatId, messageId, userId, emoji, reactions });
    }
  }, [socket]);

  const emitReactionRemoved = useCallback((chatId, messageId, userId, reactions) => {
    if (socket) {
      socket.emit('reaction_removed', { chatId, messageId, userId, reactions });
    }
  }, [socket]);

  // ── Helper: get typing text for a chat ─────────────────────────
  const getTypingText = useCallback((chatId) => {
    const chatTyping = typingStatus[chatId];
    if (!chatTyping) return null;

    // Legacy format
    if (chatTyping._legacy) return 'typing...';

    const names = Object.values(chatTyping);
    if (names.length === 0) return null;
    if (names.length === 1) return `${names[0]} is typing...`;
    if (names.length === 2) return `${names[0]} and ${names[1]} are typing...`;
    return `${names[0]} and ${names.length - 1} others are typing...`;
  }, [typingStatus]);

  // Is someone typing in this chat?
  const isTypingInChat = useCallback((chatId) => {
    const chatTyping = typingStatus[chatId];
    if (!chatTyping) return false;
    if (chatTyping._legacy) return true;
    return Object.keys(chatTyping).length > 0;
  }, [typingStatus]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        onlineUsers,
        lastSeenMap,
        typingStatus,
        joinChat,
        emitTyping,
        emitStopTyping,
        emitMessageRead,
        emitMessageEdited,
        emitMessageDeleted,
        emitReactionAdded,
        emitReactionRemoved,
        setOnlineUsers,
        activeChatId,
        setActiveChatId,
        getTypingText,
        isTypingInChat,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
