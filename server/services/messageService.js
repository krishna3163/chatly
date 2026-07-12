import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import MessageReaction from '../models/MessageReaction.js';

const populateSpecs = [
  { path: 'sender', select: 'name email avatar bio statusText isVerified' },
  {
    path: 'replyTo',
    populate: { path: 'sender', select: 'name email avatar bio statusText isVerified' },
  },
  {
    path: 'forwardedFrom',
    populate: { path: 'sender', select: 'name email avatar bio statusText isVerified' },
  },
];

export const ensureChatAccess = async (chatId, userId) => {
  return Chat.findOne({ _id: chatId, users: { $elemMatch: { $eq: userId } } });
};

export const hydrateMessage = async (messageId) => {
  return Message.findById(messageId).populate(populateSpecs);
};

export const getMessageByIdForUser = async (messageId, userId) => {
  return Message.findOne({
    _id: messageId,
    $or: [{ deletedFor: { $ne: userId } }, { deletedFor: { $exists: false } }],
  }).populate(populateSpecs);
};

export const toggleReaction = async ({ messageId, userId, emoji }) => {
  const message = await Message.findById(messageId);
  if (!message) return null;

  const existingReaction = await MessageReaction.findOne({ message: messageId, user: userId });
  const reactionMap = new Map(message.reactions || []);

  for (const [reactionEmoji, userIds] of reactionMap.entries()) {
    reactionMap.set(
      reactionEmoji,
      userIds.filter((id) => id.toString() !== userId.toString())
    );
  }

  if (existingReaction && existingReaction.emoji === emoji) {
    await MessageReaction.deleteOne({ _id: existingReaction._id });
  } else {
    await MessageReaction.findOneAndUpdate(
      { message: messageId, user: userId },
      { message: messageId, user: userId, emoji },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const users = reactionMap.get(emoji) || [];
    users.push(userId);
    reactionMap.set(emoji, users);
  }

  message.reactions = reactionMap;
  await message.save();
  return hydrateMessage(messageId);
};

export const removeReaction = async ({ messageId, userId }) => {
  const message = await Message.findById(messageId);
  if (!message) return null;

  const existingReaction = await MessageReaction.findOne({ message: messageId, user: userId });
  if (existingReaction) {
    await MessageReaction.deleteOne({ _id: existingReaction._id });
  }

  const reactionMap = new Map(message.reactions || []);
  for (const [reactionEmoji, userIds] of reactionMap.entries()) {
    reactionMap.set(
      reactionEmoji,
      userIds.filter((id) => id.toString() !== userId.toString())
    );
  }

  message.reactions = reactionMap;
  await message.save();
  return hydrateMessage(messageId);
};

export const editMessage = async ({ messageId, userId, content }) => {
  const message = await Message.findById(messageId);
  if (!message) return null;

  if (message.sender.toString() !== userId.toString()) {
    const error = new Error('You can only edit your own messages');
    error.statusCode = 403;
    throw error;
  }

  const editWindowMs = 15 * 60 * 1000;
  if (Date.now() - new Date(message.createdAt).getTime() > editWindowMs) {
    const error = new Error('Messages can only be edited within 15 minutes');
    error.statusCode = 400;
    throw error;
  }

  message.content = content;
  message.isEdited = true;
  message.editedAt = new Date();
  await message.save();
  return hydrateMessage(messageId);
};

export const deleteMessage = async ({ messageId, userId, deleteType = 'for_me' }) => {
  const message = await Message.findById(messageId);
  if (!message) return null;

  if (deleteType === 'for_everyone' && message.sender.toString() !== userId.toString()) {
    const error = new Error('Only the sender can delete for everyone');
    error.statusCode = 403;
    throw error;
  }

  if (deleteType === 'for_everyone') {
    message.isDeleted = true;
    message.deletedAt = new Date();
    message.deleteType = 'for_everyone';
    message.content = '';
    message.media = undefined;
    message.linkPreview = undefined;
  } else {
    const deletedFor = new Set((message.deletedFor || []).map((id) => id.toString()));
    deletedFor.add(userId.toString());
    message.deletedFor = Array.from(deletedFor);
    message.deleteType = 'for_me';
  }

  await message.save();
  return hydrateMessage(messageId);
};
