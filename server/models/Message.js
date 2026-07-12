import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    chat: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      required: true,
      index: true,
    },
    content: {
      type: String,
      trim: true,
      default: '',
    },
    type: {
      type: String,
      enum: [
        'text',
        'image',
        'video',
        'audio',
        'voice',
        'document',
        'gif',
        'sticker',
        'location',
        'contact',
        'poll',
        'call',
        'system',
      ],
      default: 'text',
    },

    // ── Reply Threading ──────────────────────────────────────────
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },

    // ── Forwarding ───────────────────────────────────────────────
    forwardedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
    isForwarded: {
      type: Boolean,
      default: false,
    },

    // ── Edit / Delete ────────────────────────────────────────────
    isEdited: {
      type: Boolean,
      default: false,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    originalContent: {
      type: String,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deleteType: {
      type: String,
      enum: ['for_me', 'for_everyone', null],
      default: null,
    },
    deletedFor: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],

    // ── Rich Media Attachments ───────────────────────────────────
    media: {
      url: { type: String, default: '' },
      thumbnail: { type: String, default: '' },
      fileName: { type: String, default: '' },
      fileSize: { type: Number, default: 0 },
      mimeType: { type: String, default: '' },
      duration: { type: Number, default: 0 },
      dimensions: {
        width: { type: Number, default: 0 },
        height: { type: Number, default: 0 },
      },
      waveform: [{ type: Number }],
    },

    // ── Link Preview ─────────────────────────────────────────────
    linkPreview: {
      url: { type: String, default: '' },
      title: { type: String, default: '' },
      description: { type: String, default: '' },
      image: { type: String, default: '' },
      siteName: { type: String, default: '' },
    },

    // ── Delivery Tracking ────────────────────────────────────────
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    deliveredTo: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],

    // ── Reactions (denormalized count for fast display) ───────────
    reactions: {
      type: Map,
      of: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: new Map(),
    },

    // ── Extensible metadata ──────────────────────────────────────
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

// ── Indexes ────────────────────────────────────────────────────────
messageSchema.index({ chat: 1, createdAt: -1 });
messageSchema.index({ chat: 1, type: 1 });
messageSchema.index({ sender: 1, createdAt: -1 });
messageSchema.index({ replyTo: 1 });

// ── Virtual: reaction count ────────────────────────────────────────
messageSchema.virtual('reactionCount').get(function () {
  if (!this.reactions) return 0;
  let count = 0;
  for (const users of this.reactions.values()) {
    count += users.length;
  }
  return count;
});

// Ensure virtuals are included in JSON
messageSchema.set('toJSON', { virtuals: true });
messageSchema.set('toObject', { virtuals: true });

const Message = mongoose.model('Message', messageSchema);
export default Message;
