import express from 'express';
import { protect } from '../middleware/auth.js';
import { reactionLimiter, messageLimiter } from '../middleware/rateLimit.js';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import {
  deleteMessage,
  editMessage,
  ensureChatAccess,
  getMessageByIdForUser,
  hydrateMessage,
  removeReaction,
  toggleReaction,
} from '../services/messageService.js';
import { buildLinkPreview } from '../utils/messageFormatter.js';
import { uploadAsset } from '../utils/cloudinary.js';
import { delCachePattern } from '../utils/cache.js';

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

router.put('/:messageId', protect, async (req, res) => {
  const { content } = req.body;

  if (typeof content !== 'string' || !content.trim()) {
    return res.status(400).json({ message: 'Message content is required' });
  }

  try {
    const message = await editMessage({ messageId: req.params.messageId, userId: req.user._id, content: content.trim() });
    if (!message) return res.status(404).json({ message: 'Message not found' });

    const chat = await Chat.findById(message.chat);
    if (chat) await clearChatsCacheForUsers(chat.users);

    res.json(message);
  } catch (error) {
    console.error(error);
    res.status(error.statusCode || 500).json({ message: error.message || 'Server error updating message' });
  }
});

router.delete('/:messageId', protect, async (req, res) => {
  const deleteType = req.body?.deleteType || req.query?.deleteType || 'for_me';

  try {
    const message = await deleteMessage({ messageId: req.params.messageId, userId: req.user._id, deleteType });
    if (!message) return res.status(404).json({ message: 'Message not found' });

    const chat = await Chat.findById(message.chat);
    if (chat) await clearChatsCacheForUsers(chat.users);

    res.json(message);
  } catch (error) {
    console.error(error);
    res.status(error.statusCode || 500).json({ message: error.message || 'Server error deleting message' });
  }
});

router.post('/:messageId/forward', protect, async (req, res) => {
  const { chatIds = [] } = req.body;

  if (!Array.isArray(chatIds) || chatIds.length === 0) {
    return res.status(400).json({ message: 'Please provide at least one chat to forward to' });
  }

  try {
    const sourceMessage = await getMessageByIdForUser(req.params.messageId, req.user._id);
    if (!sourceMessage) {
      return res.status(404).json({ message: 'Message not found' });
    }

    const forwardedMessages = [];
    for (const chatId of chatIds) {
      const chat = await ensureChatAccess(chatId, req.user._id);
      if (!chat) continue;

      const forwarded = await Message.create({
        sender: req.user._id,
        chat: chatId,
        content: sourceMessage.content,
        type: sourceMessage.type,
        replyTo: sourceMessage.replyTo || null,
        forwardedFrom: sourceMessage._id,
        isForwarded: true,
        media: sourceMessage.media,
        linkPreview: sourceMessage.linkPreview,
        metadata: { forwardedAt: new Date().toISOString() },
        readBy: [req.user._id],
        deliveredTo: [req.user._id],
      });

      const hydrated = await hydrateMessage(forwarded._id);
      forwardedMessages.push(hydrated);

      await Chat.findByIdAndUpdate(chatId, { latestMessage: forwarded._id });
      await clearChatsCacheForUsers(chat.users);
    }

    res.status(201).json({ forwardedMessages });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error forwarding message' });
  }
});

router.post('/:messageId/reactions', protect, reactionLimiter, async (req, res) => {
  const { emoji } = req.body;

  if (!emoji || typeof emoji !== 'string') {
    return res.status(400).json({ message: 'Emoji is required' });
  }

  try {
    const message = await toggleReaction({ messageId: req.params.messageId, userId: req.user._id, emoji: emoji.trim() });
    if (!message) return res.status(404).json({ message: 'Message not found' });
    res.json(message);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error updating reaction' });
  }
});

router.delete('/:messageId/reactions', protect, reactionLimiter, async (req, res) => {
  try {
    const message = await removeReaction({ messageId: req.params.messageId, userId: req.user._id });
    if (!message) return res.status(404).json({ message: 'Message not found' });
    res.json(message);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error removing reaction' });
  }
});

router.get('/search', protect, async (req, res) => {
  const query = String(req.query.q || '').trim();
  const chatId = req.query.chatId;

  if (!query) {
    return res.status(400).json({ message: 'Please provide a search term' });
  }

  try {
    const criteria = {
      content: { $regex: query, $options: 'i' },
      isDeleted: false,
      deletedFor: { $ne: req.user._id },
    };

    if (chatId) {
      const chat = await ensureChatAccess(chatId, req.user._id);
      if (!chat) {
        return res.status(403).json({ message: 'You do not have access to this conversation' });
      }
      criteria.chat = chatId;
    } else {
      const chats = await Chat.find({ users: { $elemMatch: { $eq: req.user._id } } }).select('_id');
      criteria.chat = { $in: chats.map((chat) => chat._id) };
    }

    const messages = await Message.find(criteria)
      .populate('sender', 'name email avatar bio statusText')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json(messages);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error searching messages' });
  }
});

router.post('/:chatId/send', protect, messageLimiter, async (req, res) => {
  const { content, type = 'text', replyTo = null, forwardedFrom = null, media = null } = req.body;

  if (!content && !media) {
    return res.status(400).json({ message: 'Message content cannot be empty' });
  }

  try {
    const chat = await ensureChatAccess(req.params.chatId, req.user._id);
    if (!chat) {
      return res.status(403).json({ message: 'You do not have access to this conversation' });
    }

    let finalMedia = media;
    if (media?.url && media.url.startsWith('data:')) {
      finalMedia = {
        ...media,
        url: await uploadAsset(media.url, 'chat_media'),
      };
    }

    const message = await Message.create({
      sender: req.user._id,
      chat: req.params.chatId,
      content: content || '',
      type,
      replyTo,
      forwardedFrom,
      isForwarded: Boolean(forwardedFrom),
      media: finalMedia || undefined,
      linkPreview: buildLinkPreview(content || ''),
      metadata: {},
      readBy: [req.user._id],
      deliveredTo: [req.user._id],
    });

    chat.latestMessage = message._id;
    await chat.save();

    const hydrated = await hydrateMessage(message._id);
    res.status(201).json(hydrated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error sending message' });
  }
});

// ─────────────────────────────────────────────────────────────────
// @desc    Delete a message (for me or for everyone)
// @route   DELETE /api/messages/:messageId
// @access  Private
// ─────────────────────────────────────────────────────────────────
router.delete('/:messageId', protect, async (req, res) => {
  const { deleteType } = req.body; // 'for_me' or 'for_everyone'

  if (!deleteType || !['for_me', 'for_everyone'].includes(deleteType)) {
    return res.status(400).json({ message: 'deleteType must be "for_me" or "for_everyone"' });
  }

  try {
    const message = await Message.findById(req.params.messageId);

    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    if (deleteType === 'for_everyone') {
      // Only the sender can delete for everyone
      if (message.sender.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Only the sender can delete for everyone' });
      }

      // Time limit: 1 hour for delete-for-everyone
      const oneHour = 60 * 60 * 1000;
      if (Date.now() - message.createdAt.getTime() > oneHour) {
        return res.status(400).json({ message: 'Messages can only be deleted for everyone within 1 hour' });
      }

      message.isDeleted = true;
      message.deletedAt = new Date();
      message.deleteType = 'for_everyone';
      message.content = '';
      message.media = { url: '', thumbnail: '', fileName: '', fileSize: 0, mimeType: '', duration: 0, dimensions: { width: 0, height: 0 }, waveform: [] };
      await message.save();
    } else {
      // Delete for me — add user to deletedFor array
      if (!message.deletedFor.includes(req.user._id)) {
        message.deletedFor.push(req.user._id);
        await message.save();
      }
    }

    res.status(200).json({
      messageId: message._id,
      deleteType,
      chatId: message.chat,
    });
  } catch (error) {
    console.error('Error deleting message:', error);
    res.status(500).json({ message: 'Server error deleting message' });
  }
});

// ─────────────────────────────────────────────────────────────────
// @desc    Forward a message to one or more chats
// @route   POST /api/messages/:messageId/forward
// @access  Private
// ─────────────────────────────────────────────────────────────────
router.post('/:messageId/forward', protect, async (req, res) => {
  const { chatIds } = req.body; // Array of chat IDs to forward to

  if (!chatIds || !Array.isArray(chatIds) || chatIds.length === 0) {
    return res.status(400).json({ message: 'Provide at least one chat to forward to' });
  }

  try {
    const originalMessage = await Message.findById(req.params.messageId);

    if (!originalMessage) {
      return res.status(404).json({ message: 'Original message not found' });
    }

    if (originalMessage.isDeleted) {
      return res.status(400).json({ message: 'Cannot forward a deleted message' });
    }

    const forwardedMessages = [];

    for (const chatId of chatIds) {
      // Verify user belongs to target chat
      const chat = await Chat.findOne({
        _id: chatId,
        users: { $elemMatch: { $eq: req.user._id } },
      });

      if (!chat) continue; // Skip chats user doesn't belong to

      const forwarded = await Message.create({
        sender: req.user._id,
        chat: chatId,
        content: originalMessage.content,
        type: originalMessage.type,
        media: originalMessage.media,
        forwardedFrom: originalMessage._id,
        isForwarded: true,
        readBy: [req.user._id],
        deliveredTo: [req.user._id],
      });

      // Update latestMessage
      await Chat.findByIdAndUpdate(chatId, { latestMessage: forwarded._id });

      const populated = await Message.findById(forwarded._id)
        .populate('sender', 'name email avatar bio statusText')
        .populate('chat');

      forwardedMessages.push(populated);
    }

    res.status(201).json(forwardedMessages);
  } catch (error) {
    console.error('Error forwarding message:', error);
    res.status(500).json({ message: 'Server error forwarding message' });
  }
});

// ─────────────────────────────────────────────────────────────────
// @desc    Add or update a reaction to a message
// @route   POST /api/messages/:messageId/reactions
// @access  Private
// ─────────────────────────────────────────────────────────────────
router.post('/:messageId/reactions', protect, async (req, res) => {
  const { emoji } = req.body;

  if (!emoji) {
    return res.status(400).json({ message: 'Emoji is required' });
  }

  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Verify user belongs to the chat
    const chat = await Chat.findOne({
      _id: message.chat,
      users: { $elemMatch: { $eq: req.user._id } },
    });
    if (!chat) {
      return res.status(403).json({ message: 'You do not have access to this conversation' });
    }

    // Upsert reaction in the separate collection
    await MessageReaction.findOneAndUpdate(
      { message: message._id, user: req.user._id },
      { emoji },
      { upsert: true, new: true }
    );

    // Also update denormalized reactions map on the message
    if (!message.reactions) {
      message.reactions = new Map();
    }

    // Remove user from all existing emoji arrays
    for (const [key, users] of message.reactions.entries()) {
      const filtered = users.filter(
        (uid) => uid.toString() !== req.user._id.toString()
      );
      if (filtered.length === 0) {
        message.reactions.delete(key);
      } else {
        message.reactions.set(key, filtered);
      }
    }

    // Add user to the new emoji
    const existing = message.reactions.get(emoji) || [];
    existing.push(req.user._id);
    message.reactions.set(emoji, existing);

    await message.save();

    res.status(200).json({
      messageId: message._id,
      chatId: message.chat,
      userId: req.user._id,
      emoji,
      reactions: Object.fromEntries(message.reactions),
    });
  } catch (error) {
    console.error('Error adding reaction:', error);
    res.status(500).json({ message: 'Server error adding reaction' });
  }
});

// ─────────────────────────────────────────────────────────────────
// @desc    Remove a reaction from a message
// @route   DELETE /api/messages/:messageId/reactions
// @access  Private
// ─────────────────────────────────────────────────────────────────
router.delete('/:messageId/reactions', protect, async (req, res) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Remove from separate collection
    await MessageReaction.findOneAndDelete({
      message: message._id,
      user: req.user._id,
    });

    // Remove from denormalized map
    if (message.reactions) {
      for (const [key, users] of message.reactions.entries()) {
        const filtered = users.filter(
          (uid) => uid.toString() !== req.user._id.toString()
        );
        if (filtered.length === 0) {
          message.reactions.delete(key);
        } else {
          message.reactions.set(key, filtered);
        }
      }
      await message.save();
    }

    res.status(200).json({
      messageId: message._id,
      chatId: message.chat,
      userId: req.user._id,
      reactions: message.reactions ? Object.fromEntries(message.reactions) : {},
    });
  } catch (error) {
    console.error('Error removing reaction:', error);
    res.status(500).json({ message: 'Server error removing reaction' });
  }
});

// ─────────────────────────────────────────────────────────────────
// @desc    Global message search across all user's chats
// @route   GET /api/messages/search
// @access  Private
// ─────────────────────────────────────────────────────────────────
router.get('/search', protect, async (req, res) => {
  const query = req.query.q;
  const limit = parseInt(req.query.limit) || 20;
  const skip = parseInt(req.query.skip) || 0;

  if (!query) {
    return res.status(400).json({ message: 'Please provide a search term' });
  }

  try {
    // Get all chat IDs the user belongs to
    const userChats = await Chat.find({
      users: { $elemMatch: { $eq: req.user._id } },
    }).select('_id');

    const chatIds = userChats.map((c) => c._id);

    const messages = await Message.find({
      chat: { $in: chatIds },
      content: { $regex: query, $options: 'i' },
      type: 'text',
      isDeleted: { $ne: true },
      deletedFor: { $ne: req.user._id },
    })
      .populate('sender', 'name email avatar')
      .populate('chat', 'chatName isGroupChat users')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    res.status(200).json(messages);
  } catch (error) {
    console.error('Error searching messages:', error);
    res.status(500).json({ message: 'Server error searching messages' });
  }
});

export default router;
