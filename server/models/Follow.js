import mongoose from 'mongoose';

const followSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    target: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['following', 'friend_requested', 'friends'],
      default: 'following',
    },
  },
  {
    timestamps: true,
  }
);

// Unique index to ensure one relationship type per user pair
followSchema.index({ user: 1, target: 1 }, { unique: true });

const Follow = mongoose.model('Follow', followSchema);
export default Follow;
