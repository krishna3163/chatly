import mongoose from 'mongoose';

const postSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    community: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Community',
      default: null,
    },
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'carousel', 'gif', 'audio', 'pdf', 'code', 'markdown', 'poll', 'link', 'article', 'job', 'event'],
      default: 'text',
    },
    content: {
      type: String,
      required: true,
    },
    media: [
      {
        url: String,
        type: { type: String, enum: ['image', 'video', 'pdf', 'audio'] },
        publicId: String,
      },
    ],
    codeSnippet: {
      language: String,
      code: String,
    },
    linkPreview: {
      url: String,
      title: String,
      description: String,
      image: String,
    },
    poll: {
      question: String,
      options: [
        {
          text: String,
          votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        },
      ],
      expiresAt: Date,
    },
    eventDetails: {
      title: String,
      startDate: Date,
      endDate: Date,
      location: String,
      attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    },
    jobDetails: {
      title: String,
      company: String,
      location: String,
      salaryRange: String,
      applicants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    },
    tags: [String],
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    dislikes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    repostOf: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      default: null,
    },
    isQuotePost: {
      type: Boolean,
      default: false,
    },
    commentCount: {
      type: Number,
      default: 0,
    },
    shareCount: {
      type: Number,
      default: 0,
    },
    viewCount: {
      type: Number,
      default: 0,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isDraft: {
      type: Boolean,
      default: false,
    },
    isNSFW: {
      type: Boolean,
      default: false,
    },
    isSpoiler: {
      type: Boolean,
      default: false,
    },
    commentsDisabled: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

postSchema.index({ tags: 1 });
postSchema.index({ user: 1, createdAt: -1 });
postSchema.index({ community: 1 });
postSchema.index({ createdAt: -1 });

const Post = mongoose.model('Post', postSchema);
export default Post;
