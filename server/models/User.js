import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    avatar: {
      type: String,
      default: '',
    },
    bio: {
      type: String,
      default: 'Hey there! I am using Chatly.',
    },
    statusText: {
      type: String,
      default: 'Available',
    },
    contacts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    isVerified: {
      type: Boolean,
      default: false,
    },

    // ── Presence & Last Seen ─────────────────────────────────────
    lastSeen: {
      type: Date,
      default: Date.now,
    },
    onlineStatus: {
      type: String,
      enum: ['online', 'offline', 'away'],
      default: 'offline',
    },

    // ── Privacy Settings ─────────────────────────────────────────
    privacySettings: {
      lastSeenVisibility: {
        type: String,
        enum: ['everyone', 'contacts', 'nobody'],
        default: 'everyone',
      },
      profilePhotoVisibility: {
        type: String,
        enum: ['everyone', 'contacts', 'nobody'],
        default: 'everyone',
      },
      readReceipts: {
        type: Boolean,
        default: true,
      },
      typingIndicator: {
        type: Boolean,
        default: true,
      },
    },

    // ── Notification Preferences ─────────────────────────────────
    notificationPreferences: {
      sound: {
        type: Boolean,
        default: true,
      },
      desktopPush: {
        type: Boolean,
        default: true,
      },
      messagePreview: {
        type: Boolean,
        default: true,
      },
    },

    // ── Blocked Users ────────────────────────────────────────────
    blockedUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
  }
);

// ── Password hashing ──────────────────────────────────────────────
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// ── Indexes ───────────────────────────────────────────────────────
userSchema.index({ name: 'text', email: 'text' });

const User = mongoose.model('User', userSchema);
export default User;
