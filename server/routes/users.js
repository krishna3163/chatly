import express from 'express';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { uploadAsset } from '../utils/cloudinary.js';

const router = express.Router();

// @desc    Get current user profile
// @route   GET /api/users/profile
// @access  Private
router.get('/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error retrieving profile' });
  }
});

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
router.put('/profile', protect, async (req, res) => {
  const { name, bio, statusText, avatar } = req.body;

  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (name) user.name = name;
    if (bio !== undefined) user.bio = bio;
    if (statusText !== undefined) user.statusText = statusText;

    if (avatar) {
      // If avatar is base64 payload, upload it
      if (avatar.startsWith('data:')) {
        const uploadUrl = await uploadAsset(avatar, 'avatars');
        user.avatar = uploadUrl;
      } else {
        user.avatar = avatar;
      }
    }

    const updatedUser = await user.save();
    
    res.json({
      _id: updatedUser._id,
      name: updatedUser.name,
      email: updatedUser.email,
      avatar: updatedUser.avatar,
      bio: updatedUser.bio,
      statusText: updatedUser.statusText,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error updating profile' });
  }
});

// @desc    Search for users to add as contacts
// @route   GET /api/users/search
// @access  Private
router.get('/search', protect, async (req, res) => {
  const query = req.query.q;

  if (!query) {
    return res.status(400).json({ message: 'Please provide a search term' });
  }

  try {
    // Search by name or email, exclude self, only search verified users
    const users = await User.find({
      $and: [
        {
          $or: [
            { name: { $regex: query, $options: 'i' } },
            { email: { $regex: query, $options: 'i' } },
          ],
        },
        { _id: { $ne: req.user._id } },
        { isVerified: true },
      ],
    }).select('name email avatar bio statusText');

    res.json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error searching users' });
  }
});

// @desc    Add a user to contacts list
// @route   POST /api/users/contacts
// @access  Private
router.post('/contacts', protect, async (req, res) => {
  const { contactId } = req.body;

  if (!contactId) {
    return res.status(400).json({ message: 'Please provide a contact ID' });
  }

  try {
    if (contactId === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot add yourself as a contact' });
    }

    const contactUser = await User.findById(contactId);
    if (!contactUser) {
      return res.status(404).json({ message: 'User to add not found' });
    }

    const currentUser = await User.findById(req.user._id);

    if (currentUser.contacts.includes(contactId)) {
      return res.status(400).json({ message: 'User is already in your contacts list' });
    }

    // Add contact for both users (mutual contacts)
    currentUser.contacts.push(contactId);
    await currentUser.save();

    if (!contactUser.contacts.includes(req.user._id)) {
      contactUser.contacts.push(req.user._id);
      await contactUser.save();
    }

    res.json({ message: 'Contact added successfully', contacts: currentUser.contacts });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error adding contact' });
  }
});

// @desc    Get contacts list of current user
// @route   GET /api/users/contacts
// @access  Private
router.get('/contacts', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate(
      'contacts',
      'name email avatar bio statusText'
    );
    res.json(user.contacts);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error retrieving contacts' });
  }
});

export default router;
