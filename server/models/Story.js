import mongoose from 'mongoose';

const storySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    mediaUrl: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ['image', 'video'],
      default: 'image',
    },
    viewers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000), // expires in 24 hours
      index: { expires: 0 },
    },
    interactiveElements: {
      poll: {
        question: String,
        options: [
          {
            text: String,
            votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
          },
        ],
      },
      questionPrompt: String,
    },
  },
  {
    timestamps: true,
  }
);

const Story = mongoose.model('Story', storySchema);
export default Story;
