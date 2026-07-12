import express from 'express';
import Moment from '../models/Moment.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { uploadAsset } from '../utils/cloudinary.js';

const router = express.Router();

// @desc    Create a moment
// @route   POST /api/moments
// @access  Private
router.post('/', protect, async (req, res) => {
  const { content, type } = req.body;

  if (!content) {
    return res.status(400).json({ message: 'Moment content is required' });
  }

  try {
    let finalContent = content;
    const momentType = type || 'text';

    if (momentType === 'image' && content.startsWith('data:')) {
      finalContent = await uploadAsset(content, 'moments');
    }

    const moment = await Moment.create({
      user: req.user._id,
      content: finalContent,
      type: momentType,
    });

    const populatedMoment = await moment.populate('user', 'name email avatar bio statusText');
    res.status(201).json(populatedMoment);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error creating moment' });
  }
});

// @desc    Get moments feed (mutual contacts + own moments)
// @route   GET /api/moments/feed
// @access  Private
router.get('/feed', protect, async (req, res) => {
  try {
    const currentUser = await User.findById(req.user._id);

    // Get moments from current user and their contacts
    const feedUserIds = [req.user._id, ...currentUser.contacts];

    const moments = await Moment.find({ user: { $in: feedUserIds } })
      .populate('user', 'name email avatar bio statusText')
      .populate('comments.user', 'name email avatar')
      .sort({ createdAt: -1 });

    res.json(moments);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error retrieving feed' });
  }
});

// @desc    Toggle like on a moment
// @route   POST /api/moments/:momentId/like
// @access  Private
router.post('/:momentId/like', protect, async (req, res) => {
  try {
    const moment = await Moment.findById(req.params.momentId);

    if (!moment) {
      return res.status(404).json({ message: 'Moment not found' });
    }

    const likeIndex = moment.likes.indexOf(req.user._id);

    if (likeIndex > -1) {
      // Already liked, so unlike
      moment.likes.splice(likeIndex, 1);
    } else {
      // Like it
      moment.likes.push(req.user._id);
    }

    await moment.save();
    
    const populated = await moment
      .populate('user', 'name email avatar bio statusText');
    
    res.json(populated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error toggle like' });
  }
});

// @desc    Comment on a moment
// @route   POST /api/moments/:momentId/comment
// @access  Private
router.post('/:momentId/comment', protect, async (req, res) => {
  const { text } = req.body;

  if (!text || !text.trim()) {
    return res.status(400).json({ message: 'Comment text cannot be empty' });
  }

  try {
    const moment = await Moment.findById(req.params.momentId);

    if (!moment) {
      return res.status(404).json({ message: 'Moment not found' });
    }

    const comment = {
      user: req.user._id,
      text: text,
    };

    moment.comments.push(comment);
    await moment.save();

    const populated = await Moment.findById(moment._id)
      .populate('user', 'name email avatar bio statusText')
      .populate('comments.user', 'name email avatar');

    res.json(populated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error adding comment' });
  }
});

export default router;
