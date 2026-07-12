import mongoose from 'mongoose';

const messageReactionSchema = new mongoose.Schema(
  {
    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    emoji: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

messageReactionSchema.index({ message: 1, user: 1 }, { unique: true });

const MessageReaction = mongoose.model('MessageReaction', messageReactionSchema);
export default MessageReaction;
import mongoose from 'mongoose';

const messageReactionSchema = new mongoose.Schema(
  {
    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    emoji: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Each user can only have one reaction per message
messageReactionSchema.index({ message: 1, user: 1 }, { unique: true });

const MessageReaction = mongoose.model('MessageReaction', messageReactionSchema);
export default MessageReaction;
