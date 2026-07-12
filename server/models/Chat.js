import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema(
  {
    chatName: {
      type: String,
      trim: true,
    },
    isGroupChat: {
      type: Boolean,
      default: false,
    },
    users: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    latestMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
    },
    groupAdmin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    avatar: {
      type: String,
      default: '',
    },

    // ── Per-user Chat Actions ────────────────────────────────────
    pinnedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    mutedBy: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        until: {
          type: Date,
          default: null, // null = muted forever
        },
      },
    ],
    archivedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],

    // ── Per-user Unread Tracking ─────────────────────────────────
    unreadCount: {
      type: Map,
      of: Number,
      default: new Map(),
    },

    // ── Chat Customization ───────────────────────────────────────
    customization: {
      wallpaper: { type: String, default: '' },
      theme: { type: String, default: 'default' },
      quickEmoji: { type: String, default: '👍' },
    },
  },
  {
    timestamps: true,
  }
);

// ── Indexes ────────────────────────────────────────────────────────
chatSchema.index({ users: 1 });
chatSchema.index({ updatedAt: -1 });

// ── Instance Methods ───────────────────────────────────────────────

/**
 * Check if a user has muted this chat (and mute hasn't expired).
 */
chatSchema.methods.isMutedFor = function (userId) {
  const entry = this.mutedBy.find(
    (m) => m.user && m.user.toString() === userId.toString()
  );
  if (!entry) return false;
  if (!entry.until) return true; // muted forever
  return new Date() < entry.until;
};

/**
 * Increment unread count for a specific user.
 */
chatSchema.methods.incrementUnread = function (userId) {
  const key = userId.toString();
  const current = this.unreadCount.get(key) || 0;
  this.unreadCount.set(key, current + 1);
  return this.save();
};

/**
 * Reset unread count for a specific user.
 */
chatSchema.methods.resetUnread = function (userId) {
  this.unreadCount.set(userId.toString(), 0);
  return this.save();
};

const Chat = mongoose.model('Chat', chatSchema);
export default Chat;
