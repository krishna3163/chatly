import express from 'express';
import Post from '../models/Post.js';
import User from '../models/User.js';
import Follow from '../models/Follow.js';
import { protect } from '../middleware/auth.js';
import { uploadAsset } from '../utils/cloudinary.js';

const router = express.Router();

// Helper to calculate algorithmic feed ranking (Time-Decay Popularity)
const rankPosts = (posts) => {
  return posts.map(post => {
    const score = (post.likes.length - (post.dislikes ? post.dislikes.length : 0)) + 
                  (post.commentCount * 2) + 
                  (post.shareCount * 3);
    const timeHours = (Date.now() - new Date(post.createdAt).getTime()) / (1000 * 60 * 60);
    const gravity = 1.5;
    const weight = score / Math.pow(timeHours + 2, gravity);
    
    return { post, weight };
  })
  .sort((a, b) => b.weight - a.weight)
  .map(item => item.post);
};

// @desc    Get Home Feed (Following + AI Recommendations)
// @route   GET /api/posts/feed/home
// @access  Private
router.get('/feed/home', protect, async (req, res) => {
  try {
    // 1. Get user follows
    const followedList = await Follow.find({ user: req.user._id, status: 'following' }).select('target');
    const followedUserIds = followedList.map(f => f.target);
    
    // Add self to view own posts
    followedUserIds.push(req.user._id);

    // 2. Fetch posts from follows + general posts for recommendations
    const posts = await Post.find({
      isDraft: false,
      community: null // Personal feeds
    })
    .populate('user', 'name email avatar bio statusText isVerified')
    .populate('repostOf')
    .sort({ createdAt: -1 })
    .limit(100);

    // 3. Separate into following and general
    const followingPosts = posts.filter(post => followedUserIds.some(id => id.toString() === post.user._id.toString()));
    const generalPosts = posts.filter(post => !followedUserIds.some(id => id.toString() === post.user._id.toString()));

    // 4. Rank general posts and combine (following posts prioritized at top, followed by ranked recommendations)
    const rankedRecommendations = rankPosts(generalPosts);
    const homeFeed = [...followingPosts, ...rankedRecommendations];

    res.json(homeFeed);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error loading home feed' });
  }
});

// @desc    Get Following Feed (Chronological follows only)
// @route   GET /api/posts/feed/following
// @access  Private
router.get('/feed/following', protect, async (req, res) => {
  try {
    const followedList = await Follow.find({ user: req.user._id, status: 'following' }).select('target');
    const followedUserIds = followedList.map(f => f.target);

    const posts = await Post.find({
      user: { $in: followedUserIds },
      isDraft: false,
      community: null
    })
    .populate('user', 'name email avatar bio statusText isVerified')
    .populate('repostOf')
    .sort({ createdAt: -1 });

    res.json(posts);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error loading following feed' });
  }
});

// @desc    Get Trending Feed (Algorithmically ranked global posts)
// @route   GET /api/posts/feed/trending
// @access  Private
router.get('/feed/trending', protect, async (req, res) => {
  try {
    // Fetch global posts created in the last 7 days
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const posts = await Post.find({
      createdAt: { $gte: sevenDaysAgo },
      isDraft: false
    })
    .populate('user', 'name email avatar bio statusText isVerified')
    .populate('repostOf');

    const trendingFeed = rankPosts(posts);
    res.json(trendingFeed);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error loading trending feed' });
  }
});

// @desc    Get Latest Feed (Global chronological)
// @route   GET /api/posts/feed/latest
// @access  Private
router.get('/feed/latest', protect, async (req, res) => {
  try {
    const posts = await Post.find({ isDraft: false })
      .populate('user', 'name email avatar bio statusText isVerified')
      .populate('repostOf')
      .sort({ createdAt: -1 });
    res.json(posts);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error loading latest feed' });
  }
});

// @desc    Get Explore Feed (Media posts only)
// @route   GET /api/posts/feed/explore
// @access  Private
router.get('/feed/explore', protect, async (req, res) => {
  try {
    const posts = await Post.find({
      type: { $in: ['image', 'video', 'carousel'] },
      isDraft: false
    })
    .populate('user', 'name email avatar bio statusText isVerified')
    .populate('repostOf');

    const rankedExplore = rankPosts(posts);
    res.json(rankedExplore);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error loading explore feed' });
  }
});

// @desc    Get Community Feed
// @route   GET /api/posts/feed/community/:communityId
// @access  Private
router.get('/feed/community/:communityId', protect, async (req, res) => {
  try {
    const posts = await Post.find({
      community: req.params.communityId,
      isDraft: false
    })
    .populate('user', 'name email avatar bio statusText isVerified')
    .populate('repostOf')
    .sort({ createdAt: -1 });

    res.json(posts);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error loading community feed' });
  }
});

// @desc    Get Hashtag Feed
// @route   GET /api/posts/feed/hashtag/:hashtag
// @access  Private
router.get('/feed/hashtag/:hashtag', protect, async (req, res) => {
  try {
    const posts = await Post.find({
      tags: req.params.hashtag.toLowerCase(),
      isDraft: false
    })
    .populate('user', 'name email avatar bio statusText isVerified')
    .populate('repostOf')
    .sort({ createdAt: -1 });

    res.json(posts);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error loading hashtag feed' });
  }
});

// @desc    Create a Post (Supports text, markdown, media, polls, code snippets, events, etc.)
// @route   POST /api/posts
// @access  Private
router.post('/', protect, async (req, res) => {
  const {
    type,
    content,
    media, // Array of { url: base64, type: 'image'|'video' }
    codeSnippet,
    linkPreview,
    poll,
    eventDetails,
    jobDetails,
    community,
    isDraft,
    isNSFW,
    isSpoiler,
    commentsDisabled
  } = req.body;

  if (!content && (!media || media.length === 0) && !poll && !codeSnippet) {
    return res.status(400).json({ message: 'Post content cannot be empty' });
  }

  try {
    // 1. Upload base64 media resources to Cloudinary
    const uploadedMedia = [];
    if (media && media.length > 0) {
      for (const item of media) {
        if (item.url && item.url.startsWith('data:')) {
          const uploadUrl = await uploadAsset(item.url, 'posts');
          uploadedMedia.push({
            url: uploadUrl,
            type: item.type || 'image',
          });
        } else if (item.url) {
          uploadedMedia.push(item);
        }
      }
    }

    // 2. Extract tags (hashtags) from content
    const hashtagRegex = /#(\w+)/g;
    const tags = [];
    let match;
    while ((match = hashtagRegex.exec(content)) !== null) {
      tags.push(match[1].toLowerCase());
    }

    // 3. Save new Post
    const post = await Post.create({
      user: req.user._id,
      type: type || 'text',
      content: content || '',
      media: uploadedMedia,
      codeSnippet,
      linkPreview,
      poll: poll ? {
        question: poll.question,
        options: poll.options.map(opt => ({ text: opt, votes: [] })),
        expiresAt: poll.expiresAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      } : undefined,
      eventDetails,
      jobDetails,
      community: community || null,
      tags,
      isDraft: isDraft || false,
      isNSFW: isNSFW || false,
      isSpoiler: isSpoiler || false,
      commentsDisabled: commentsDisabled || false
    });

    const populated = await post.populate('user', 'name email avatar bio statusText isVerified');
    res.status(201).json(populated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error creating post' });
  }
});

// @desc    Edit a Post
// @route   PUT /api/posts/:postId
// @access  Private
router.put('/:postId', protect, async (req, res) => {
  const { content, isNSFW, isSpoiler, commentsDisabled } = req.body;
  try {
    const post = await Post.findById(req.params.postId);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (post.user.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Unauthorized to edit this post' });
    }

    if (content !== undefined) post.content = content;
    if (isNSFW !== undefined) post.isNSFW = isNSFW;
    if (isSpoiler !== undefined) post.isSpoiler = isSpoiler;
    if (commentsDisabled !== undefined) post.commentsDisabled = commentsDisabled;

    await post.save();
    const populated = await post.populate('user', 'name email avatar bio statusText isVerified');
    res.json(populated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error updating post' });
  }
});

// @desc    Delete a Post
// @route   DELETE /api/posts/:postId
// @access  Private
router.delete('/:postId', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.postId);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (post.user.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Unauthorized to delete this post' });
    }

    await Post.findByIdAndDelete(req.params.postId);
    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error deleting post' });
  }
});

// @desc    Pin/Unpin a Post
// @route   PUT /api/posts/:postId/pin
// @access  Private
router.put('/:postId/pin', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.postId);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (post.user.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Unauthorized to pin this post' });
    }

    post.isPinned = !post.isPinned;
    await post.save();
    res.json(post);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error toggling pin status' });
  }
});

// @desc    Toggle Like on a Post
// @route   POST /api/posts/:postId/like
// @access  Private
router.post('/:postId/like', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.postId);
    if (!post) return res.status(404).json({ message: 'Post not found' });

    const likeIndex = post.likes.indexOf(req.user._id);
    if (likeIndex > -1) {
      post.likes.splice(likeIndex, 1);
    } else {
      post.likes.push(req.user._id);
    }

    await post.save();
    const populated = await post.populate('user', 'name email avatar bio statusText isVerified');
    res.json(populated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error toggle like' });
  }
});

// @desc    Cast Vote in a Poll
// @route   POST /api/posts/:postId/poll/vote
// @access  Private
router.post('/:postId/poll/vote', protect, async (req, res) => {
  const { optionId } = req.body;
  try {
    const post = await Post.findById(req.params.postId);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (!post.poll) return res.status(400).json({ message: 'This post is not a poll' });

    // Check if user has already voted on any option
    const alreadyVoted = post.poll.options.some(opt => opt.votes.includes(req.user._id));
    if (alreadyVoted) {
      return res.status(400).json({ message: 'You have already voted' });
    }

    const option = post.poll.options.id(optionId);
    if (!option) return res.status(404).json({ message: 'Option not found' });

    option.votes.push(req.user._id);
    await post.save();
    const populated = await post.populate('user', 'name email avatar bio statusText isVerified');
    res.json(populated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error casting vote' });
  }
});

export default router;
