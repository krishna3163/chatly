import express from 'express';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { uploadAsset } from '../utils/cloudinary.js';
import { buildLinkPreview } from '../utils/messageFormatter.js';
import { getCache, setCache, delCachePattern } from '../utils/cache.js';

const router = express.Router();

// Helper to clear chats cache for participants
const clearChatsCacheForUsers = async (userIds) => {
  if (!userIds || userIds.length === 0) return;
  try {
    const promises = userIds.map(userId => delCachePattern(`chats:user:${userId.toString()}:*`));
    await Promise.all(promises);
  } catch (err) {
    console.error('[CACHE] Error clearing user chats cache:', err.message);
  }
};

// @desc    Access or create a 1:1 chat
// @route   POST /api/chats
// @access  Private
router.post('/', protect, async (req, res) => {
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ message: 'User ID param not sent with request' });
  }

  try {
    // Check if 1:1 chat already exists
    let isChat = await Chat.find({
      isGroupChat: false,
      $and: [
        { users: { $elemMatch: { $eq: req.user._id } } },
        { users: { $elemMatch: { $eq: userId } } },
      ],
    })
      .populate('users', '-password')
      .populate('latestMessage');

    isChat = await User.populate(isChat, {
      path: 'latestMessage.sender',
      select: 'name email avatar bio statusText',
    });

    if (isChat.length > 0) {
      res.send(isChat[0]);
    } else {
      // Create new chat
      const chatData = {
        chatName: 'sender',
        isGroupChat: false,
        users: [req.user._id, userId],
      };

      const createdChat = await Chat.create(chatData);
      const fullChat = await Chat.findOne({ _id: createdChat._id }).populate(
        'users',
        '-password'
      );
      await clearChatsCacheForUsers(chatData.users);
      res.status(200).json(fullChat);
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error accessing chat' });
  }
});

// @desc    Get all chats for current user (with filter support)
// @route   GET /api/chats?filter=all|archived|pinned
// @access  Private
router.get('/', protect, async (req, res) => {
  const filter = req.query.filter || 'all'; // all | archived | pinned
  const cacheKey = `chats:user:${req.user._id}:filter:${filter}`;

  try {
    const cachedChats = await getCache(cacheKey);
    if (cachedChats) {
      return res.status(200).send(cachedChats);
    }

    let query = { users: { $elemMatch: { $eq: req.user._id } } };

    if (filter === 'archived') {
      query.archivedBy = { $elemMatch: { $eq: req.user._id } };
    } else if (filter !== 'pinned') {
      // Default view: exclude archived chats
      query.archivedBy = { $not: { $elemMatch: { $eq: req.user._id } } };
    }

    if (filter === 'pinned') {
      query.pinnedBy = { $elemMatch: { $eq: req.user._id } };
    }

    let chats = await Chat.find(query)
      .populate('users', '-password')
      .populate('groupAdmin', '-password')
      .populate('latestMessage')
      .sort({ updatedAt: -1 });

    chats = await User.populate(chats, {
      path: 'latestMessage.sender',
      select: 'name email avatar bio statusText',
    });

    // Sort: pinned chats first, then by updatedAt
    chats.sort((a, b) => {
      const aPinned = a.pinnedBy?.includes(req.user._id) ? 1 : 0;
      const bPinned = b.pinnedBy?.includes(req.user._id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });

    await setCache(cacheKey, chats, 600); // Cache for 10 minutes

    res.status(200).send(chats);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error retrieving chats' });
  }
});

// @desc    Create a group chat
// @route   POST /api/chats/group
// @access  Private
router.post('/group', protect, async (req, res) => {
  const { users, name, avatar } = req.body;

  if (!users || !name) {
    return res.status(400).send({ message: 'Please fill in all fields' });
  }

  let parsedUsers;
  try {
    parsedUsers = typeof users === 'string' ? JSON.parse(users) : users;
  } catch (error) {
    return res.status(400).send({ message: 'Invalid users format' });
  }

  if (!Array.isArray(parsedUsers) || parsedUsers.length < 2) {
    return res.status(400).send({ message: 'More than 2 users are required to form a group chat' });
  }

  // Add current user to group if not already present
  const currentUserIdStr = req.user._id.toString();
  const alreadyInGroup = parsedUsers.some(
    (id) => (id && id._id ? id._id.toString() : (id ? id.toString() : '')) === currentUserIdStr
  );
  if (!alreadyInGroup) {
    parsedUsers.push(req.user._id);
  }

  try {
    let groupAvatarUrl = '';
    if (avatar && avatar.startsWith('data:')) {
      groupAvatarUrl = await uploadAsset(avatar, 'group_avatars');
    }

    const groupChat = await Chat.create({
      chatName: name,
      users: parsedUsers,
      isGroupChat: true,
      groupAdmin: req.user._id,
      avatar: groupAvatarUrl,
    });

    const fullGroupChat = await Chat.findOne({ _id: groupChat._id })
      .populate('users', '-password')
      .populate('groupAdmin', '-password');

    await clearChatsCacheForUsers(parsedUsers);

    res.status(200).json(fullGroupChat);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error creating group' });
  }
});

// @desc    Rename group
// @route   PUT /api/chats/group-rename
// @access  Private
router.put('/group-rename', protect, async (req, res) => {
  const { chatId, chatName } = req.body;

  if (!chatId || !chatName) {
    return res.status(400).json({ message: 'Chat ID and name are required' });
  }

  try {
    const updatedChat = await Chat.findByIdAndUpdate(
      chatId,
      { chatName: chatName },
      { new: true }
    )
      .populate('users', '-password')
      .populate('groupAdmin', '-password');

    if (!updatedChat) {
      return res.status(404).json({ message: 'Chat Not Found' });
    } else {
      await clearChatsCacheForUsers(updatedChat.users);
      res.json(updatedChat);
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error renaming group' });
  }
});

// @desc    Add member to group
// @route   PUT /api/chats/group-add
// @access  Private
router.put('/group-add', protect, async (req, res) => {
  const { chatId, userId } = req.body;

  if (!chatId || !userId) {
    return res.status(400).json({ message: 'Chat ID and User ID are required' });
  }

  try {
    // Optional: Check if request sender is admin
    const chat = await Chat.findById(chatId);
    if (!chat) {
      return res.status(404).json({ message: 'Chat Not Found' });
    }

    if (chat.isGroupChat && chat.groupAdmin.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only group admin can add members' });
    }

    if (chat.users.includes(userId)) {
      return res.status(400).json({ message: 'User is already in group' });
    }

    const added = await Chat.findByIdAndUpdate(
      chatId,
      { $push: { users: userId } },
      { new: true }
    )
      .populate('users', '-password')
      .populate('groupAdmin', '-password');

    await clearChatsCacheForUsers(added.users);
    res.json(added);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error adding member' });
  }
});

// @desc    Remove member from group / Leave group
// @route   PUT /api/chats/group-remove
// @access  Private
router.put('/group-remove', protect, async (req, res) => {
  const { chatId, userId } = req.body;

  if (!chatId || !userId) {
    return res.status(400).json({ message: 'Chat ID and User ID are required' });
  }

  try {
    const chat = await Chat.findById(chatId);
    if (!chat) {
      return res.status(404).json({ message: 'Chat Not Found' });
    }

    // A user can remove themselves (leave), or admin can remove anyone
    const isSelfRemove = userId === req.user._id.toString();
    const isAdmin = chat.groupAdmin.toString() === req.user._id.toString();

    if (!isSelfRemove && !isAdmin) {
      return res.status(403).json({ message: 'Only group admin can remove members' });
    }

    const removed = await Chat.findByIdAndUpdate(
      chatId,
      { $pull: { users: userId } },
      { new: true }
    )
      .populate('users', '-password')
      .populate('groupAdmin', '-password');

    await clearChatsCacheForUsers([...(removed?.users || []), userId]);
    res.json(removed);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error removing member' });
  }
});

// @desc    Get paginated messages for a chat
// @route   GET /api/chats/:chatId/messages
// @access  Private
router.get('/:chatId/messages', protect, async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 30;
  const skip = (page - 1) * limit;

  try {
    // Check if user belongs to this chat
    const chat = await Chat.findOne({
      _id: req.params.chatId,
      users: { $elemMatch: { $eq: req.user._id } },
    });

    if (!chat) {
      return res.status(403).json({ message: 'You do not have access to this conversation' });
    }

    const messageQuery = {
      chat: req.params.chatId,
      // Exclude messages deleted for this user
      deletedFor: { $ne: req.user._id },
    };

    const messages = await Message.find(messageQuery)
      .populate('sender', 'name email avatar bio statusText')
      .populate({
        path: 'replyTo',
        populate: { path: 'sender', select: 'name avatar' },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // Count total messages for pagination
    const totalMessages = await Message.countDocuments(messageQuery);

    res.status(200).json({
      messages, // client can reverse this to display chronological order
      currentPage: page,
      totalPages: Math.ceil(totalMessages / limit),
      totalMessages,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error retrieving messages' });
  }
});

// @desc    Send a message (supports all types, replies, forwarding)
// @route   POST /api/chats/:chatId/messages
// @access  Private
router.post('/:chatId/messages', protect, async (req, res) => {
  const { content, type, replyTo, media: mediaData } = req.body;
  const msgType = type || 'text';

  // Text messages require content; media messages require media URL or base64
  if (msgType === 'text' && (!content || !content.trim())) {
    return res.status(400).json({ message: 'Message content cannot be empty' });
  }

  try {
    // Verify user belongs to this chat
    const chat = await Chat.findOne({
      _id: req.params.chatId,
      users: { $elemMatch: { $eq: req.user._id } },
    });
    if (!chat) {
      return res.status(403).json({ message: 'You do not have access to this conversation' });
    }

    let finalContent = content || '';
    let mediaObj = {};

    // Handle media uploads (image, video, audio, voice, document)
    const mediaTypes = ['image', 'video', 'audio', 'voice', 'document', 'gif'];
    if (mediaTypes.includes(msgType)) {
      if (content && content.startsWith('data:')) {
        // Base64 upload
        const uploadedUrl = await uploadAsset(content, 'chat_media');
        mediaObj = {
          url: uploadedUrl,
          ...(mediaData || {}),
        };
        finalContent = mediaData?.fileName || msgType;
      } else if (mediaData && mediaData.url) {
        // Already uploaded URL
        mediaObj = mediaData;
        finalContent = mediaData.fileName || content || msgType;
      } else if (content) {
        finalContent = content;
      }
    }

    const messageData = {
      sender: req.user._id,
      content: finalContent,
      type: msgType,
      chat: req.params.chatId,
      readBy: [req.user._id],
      deliveredTo: [req.user._id],
      linkPreview: buildLinkPreview(content || ''),
    };

    // Attach media if present
    if (Object.keys(mediaObj).length > 0) {
      messageData.media = mediaObj;
    }

    // Reply threading
    if (replyTo) {
      messageData.replyTo = replyTo;
    }

    let newMessage = await Message.create(messageData);

    newMessage = await newMessage.populate('sender', 'name email avatar bio statusText');
    newMessage = await newMessage.populate('chat');
    if (newMessage.replyTo) {
      newMessage = await newMessage.populate({
        path: 'replyTo',
        populate: { path: 'sender', select: 'name avatar' },
      });
    }
    newMessage = await User.populate(newMessage, {
      path: 'chat.users',
      select: 'name email avatar bio statusText',
    });

    // Update latestMessage in Chat
    await Chat.findByIdAndUpdate(req.params.chatId, {
      latestMessage: newMessage._id,
    });

    // Increment unread count for all other users in the chat
    for (const chatUser of chat.users) {
      if (chatUser.toString() !== req.user._id.toString()) {
        const key = chatUser.toString();
        const current = chat.unreadCount?.get(key) || 0;
        chat.unreadCount.set(key, current + 1);
      }
    }
    await chat.save();

    await clearChatsCacheForUsers(chat.users);

    res.status(201).json(newMessage);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error sending message' });
  }
});

// @desc    Mark all messages in chat as read
// @route   PUT /api/chats/:chatId/read
// @access  Private
router.put('/:chatId/read', protect, async (req, res) => {
  try {
    await Message.updateMany(
      { chat: req.params.chatId, readBy: { $ne: req.user._id } },
      { $addToSet: { readBy: req.user._id, deliveredTo: req.user._id } }
    );

    // Reset unread count for this user
    const chat = await Chat.findById(req.params.chatId);
    if (chat && chat.unreadCount) {
      chat.unreadCount.set(req.user._id.toString(), 0);
      await chat.save();
      await clearChatsCacheForUsers([req.user._id]);
    }

    res.status(200).json({ message: 'Messages marked as read' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error marking read' });
  }
});

// @desc    Search messages in conversation
// @route   GET /api/chats/:chatId/search
// @access  Private
router.get('/:chatId/search', protect, async (req, res) => {
  const query = req.query.q;

  if (!query) {
    return res.status(400).json({ message: 'Please provide search term' });
  }

  try {
    const messages = await Message.find({
      chat: req.params.chatId,
      content: { $regex: query, $options: 'i' },
      type: 'text', // only search text messages
    }).populate('sender', 'name email avatar');

    res.status(200).json(messages);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error searching messages' });
  }
});

// ═══════════════════════════════════════════════════════════════════
// NEW ENDPOINTS: Pin, Mute, Archive, Media Gallery, Delete Chat
// ═══════════════════════════════════════════════════════════════════

// @desc    Pin/unpin a conversation
// @route   PUT /api/chats/:chatId/pin
// @access  Private
router.put('/:chatId/pin', protect, async (req, res) => {
  try {
    const chat = await Chat.findOne({
      _id: req.params.chatId,
      users: { $elemMatch: { $eq: req.user._id } },
    });

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    const isPinned = chat.pinnedBy?.includes(req.user._id);

    if (isPinned) {
      await Chat.findByIdAndUpdate(req.params.chatId, {
        $pull: { pinnedBy: req.user._id },
      });
    } else {
      // Max 3 pinned chats per user
      const pinnedCount = await Chat.countDocuments({
        users: { $elemMatch: { $eq: req.user._id } },
        pinnedBy: { $elemMatch: { $eq: req.user._id } },
      });
      if (pinnedCount >= 3) {
        return res.status(400).json({ message: 'You can pin a maximum of 3 chats' });
      }
      await Chat.findByIdAndUpdate(req.params.chatId, {
        $addToSet: { pinnedBy: req.user._id },
      });
    }

    await clearChatsCacheForUsers([req.user._id]);

    res.status(200).json({ pinned: !isPinned });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error toggling pin' });
  }
});

// @desc    Mute/unmute a conversation
// @route   PUT /api/chats/:chatId/mute
// @access  Private
router.put('/:chatId/mute', protect, async (req, res) => {
  const { duration } = req.body; // 'forever' | '8h' | '1w' | 'unmute'

  try {
    const chat = await Chat.findOne({
      _id: req.params.chatId,
      users: { $elemMatch: { $eq: req.user._id } },
    });

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    // Remove existing mute entry for this user
    chat.mutedBy = chat.mutedBy.filter(
      (m) => m.user && m.user.toString() !== req.user._id.toString()
    );

    if (duration !== 'unmute') {
      let until = null;
      if (duration === '8h') until = new Date(Date.now() + 8 * 60 * 60 * 1000);
      else if (duration === '1w') until = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      // else 'forever' => until stays null

      chat.mutedBy.push({ user: req.user._id, until });
    }

    await chat.save();
    await clearChatsCacheForUsers([req.user._id]);
    res.status(200).json({ muted: duration !== 'unmute', duration });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error toggling mute' });
  }
});

// @desc    Archive/unarchive a conversation
// @route   PUT /api/chats/:chatId/archive
// @access  Private
router.put('/:chatId/archive', protect, async (req, res) => {
  try {
    const chat = await Chat.findOne({
      _id: req.params.chatId,
      users: { $elemMatch: { $eq: req.user._id } },
    });

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    const isArchived = chat.archivedBy?.includes(req.user._id);

    if (isArchived) {
      await Chat.findByIdAndUpdate(req.params.chatId, {
        $pull: { archivedBy: req.user._id },
      });
    } else {
      await Chat.findByIdAndUpdate(req.params.chatId, {
        $addToSet: { archivedBy: req.user._id },
      });
    }

    await clearChatsCacheForUsers([req.user._id]);
    res.status(200).json({ archived: !isArchived });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error toggling archive' });
  }
});

// @desc    Get shared media for a chat (images, videos, documents)
// @route   GET /api/chats/:chatId/media
// @access  Private
router.get('/:chatId/media', protect, async (req, res) => {
  const mediaType = req.query.type || 'all'; // all | image | video | document | audio
  const limit = parseInt(req.query.limit) || 30;
  const skip = parseInt(req.query.skip) || 0;

  try {
    const chat = await Chat.findOne({
      _id: req.params.chatId,
      users: { $elemMatch: { $eq: req.user._id } },
    });

    if (!chat) {
      return res.status(403).json({ message: 'You do not have access to this conversation' });
    }

    const typeFilter = mediaType === 'all'
      ? { $in: ['image', 'video', 'document', 'audio', 'voice', 'gif'] }
      : mediaType;

    const media = await Message.find({
      chat: req.params.chatId,
      type: typeFilter,
      isDeleted: { $ne: true },
      deletedFor: { $ne: req.user._id },
    })
      .populate('sender', 'name avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('type content media sender createdAt');

    res.status(200).json(media);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error fetching media' });
  }
});

// @desc    Delete a conversation (for me)
// @route   DELETE /api/chats/:chatId
// @access  Private
router.delete('/:chatId', protect, async (req, res) => {
  try {
    const chat = await Chat.findOne({
      _id: req.params.chatId,
      users: { $elemMatch: { $eq: req.user._id } },
    });

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    // Mark all messages as deleted for this user
    await Message.updateMany(
      { chat: req.params.chatId },
      { $addToSet: { deletedFor: req.user._id } }
    );

    // Archive the chat (don't actually delete it from DB)
    await Chat.findByIdAndUpdate(req.params.chatId, {
      $addToSet: { archivedBy: req.user._id },
    });

    await clearChatsCacheForUsers([req.user._id]);

    res.status(200).json({ message: 'Conversation deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error deleting conversation' });
  }
});

export default router;
