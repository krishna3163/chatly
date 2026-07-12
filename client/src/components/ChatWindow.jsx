import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api, useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  Phone,
  Video,
  Search,
  Paperclip,
  Send,
  User,
  Users,
  Image,
  ArrowLeft,
  X,
  CheckCheck,
  MoreVertical,
  Loader2,
  Calendar,
  MessageSquare,
} from 'lucide-react';

const ChatWindow = ({ chat, onBack, onTriggerCall }) => {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);

  const { user } = useAuth();
  const { socket, joinChat, emitTyping, emitStopTyping, onlineUsers, setActiveChatId, isTypingInChat, getTypingText, lastSeenMap, emitMessageRead } = useSocket();

  const messagesEndRef = useRef(null);
  const listContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const otherUser = chat?.isGroupChat ? null : chat?.users.find((u) => u._id !== user._id);
  const isOtherUserOnline = otherUser ? onlineUsers.has(otherUser._id) : false;
  const isTypingNow = isTypingInChat(chat?._id);
  const typingText = getTypingText(chat?._id);

  const fetchMessages = useCallback(async (pageNum, replace = false) => {
    if (!chat?._id) return;
    if (pageNum === 1) setLoadingMessages(true);
    else setLoadingMore(true);

    try {
      const response = await api.get(`/api/chats/${chat._id}/messages?page=${pageNum}&limit=30`);
      const fetched = response.data.messages; // Sorted -createdAt
      
      // We want to reverse these messages to render chronological order
      const reversed = [...fetched].reverse();

      if (replace) {
        setMessages(reversed);
      } else {
        // Prepend messages for older pages, but keep chronological order
        setMessages((prev) => [...reversed, ...prev]);
      }
      
      setTotalPages(response.data.totalPages);
      setPage(pageNum);

      // Mark messages as read
      await api.put(`/api/chats/${chat._id}/read`);
    } catch (error) {
      console.error('Error fetching messages:', error);
    } finally {
      setLoadingMessages(false);
      setLoadingMore(false);
    }
  }, [chat?._id]);

  useEffect(() => {
    if (chat?._id) {
      setActiveChatId(chat._id);
      fetchMessages(1, true);
      joinChat(chat._id);
      setIsTyping(false);
      setInputText('');
      setShowSearch(false);
      setSearchQuery('');
      setSearchResults([]);
      
      // Scroll to bottom
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      }, 100);
    }
    return () => {
      setActiveChatId(null);
    };
  }, [chat?._id, fetchMessages, joinChat, setActiveChatId]);

  // Handle socket real-time messages
  useEffect(() => {
    if (!socket || !chat?._id) return;

    const handleMessageReceived = (newMessage) => {
      const msgChatId = newMessage.chat?._id || newMessage.chat;
      if (msgChatId === chat._id) {
        setMessages((prev) => [...prev, newMessage]);
        
        // Scroll to bottom
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 50);

        // Mark read via socket + API
        emitMessageRead(chat._id);
        api.put(`/api/chats/${chat._id}/read`).catch(console.error);
      }
    };

    // Handle real-time message edits
    const handleMessageEdited = ({ messageId, content, editedAt }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === messageId ? { ...msg, content, isEdited: true, editedAt } : msg
        )
      );
    };

    // Handle real-time message deletes
    const handleMessageDeleted = ({ messageId, deleteType }) => {
      if (deleteType === 'for_everyone') {
        setMessages((prev) =>
          prev.map((msg) =>
            msg._id === messageId
              ? { ...msg, isDeleted: true, content: '', deleteType }
              : msg
          )
        );
      }
    };

    // Handle real-time reactions
    const handleReactionAdded = ({ messageId, reactions }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === messageId ? { ...msg, reactions } : msg
        )
      );
    };

    const handleReactionRemoved = ({ messageId, reactions }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === messageId ? { ...msg, reactions } : msg
        )
      );
    };

    // Handle delivery receipts
    const handleDelivered = ({ messageId, userId: deliveredUserId }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === messageId
            ? { ...msg, deliveredTo: [...(msg.deliveredTo || []), deliveredUserId] }
            : msg
        )
      );
    };

    // Handle read receipts
    const handleRead = ({ chatId, userId: readUserId }) => {
      if (chatId === chat._id) {
        setMessages((prev) =>
          prev.map((msg) => ({
            ...msg,
            readBy: msg.readBy?.includes(readUserId)
              ? msg.readBy
              : [...(msg.readBy || []), readUserId],
          }))
        );
      }
    };

    socket.on('message_received', handleMessageReceived);
    socket.on('message_edited', handleMessageEdited);
    socket.on('message_deleted', handleMessageDeleted);
    socket.on('reaction_added', handleReactionAdded);
    socket.on('reaction_removed', handleReactionRemoved);
    socket.on('message_delivered', handleDelivered);
    socket.on('message_read', handleRead);

    return () => {
      socket.off('message_received', handleMessageReceived);
      socket.off('message_edited', handleMessageEdited);
      socket.off('message_deleted', handleMessageDeleted);
      socket.off('reaction_added', handleReactionAdded);
      socket.off('reaction_removed', handleReactionRemoved);
      socket.off('message_delivered', handleDelivered);
      socket.off('message_read', handleRead);
    };
  }, [socket, chat?._id, emitMessageRead]);

  // Handle scroll logic for pagination
  const handleScroll = () => {
    if (!listContainerRef.current || loadingMore || page >= totalPages) return;

    if (listContainerRef.current.scrollTop === 0) {
      const currentScrollHeight = listContainerRef.current.scrollHeight;
      
      // Load next page
      fetchMessages(page + 1).then(() => {
        // Restore scroll position
        setTimeout(() => {
          if (listContainerRef.current) {
            listContainerRef.current.scrollTop = listContainerRef.current.scrollHeight - currentScrollHeight;
          }
        }, 50);
      });
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const textToSend = inputText;
    setInputText('');
    emitStopTyping(chat._id);
    setIsTyping(false);

    try {
      const response = await api.post(`/api/chats/${chat._id}/messages`, {
        content: textToSend,
        type: 'text',
      });

      setMessages((prev) => [...prev, response.data]);
      
      // Emit to server
      if (socket) {
        socket.emit('new_message', response.data);
      }

      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  const handleInputChange = (e) => {
    setInputText(e.target.value);

    if (!isTyping) {
      setIsTyping(true);
      emitTyping(chat._id);
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      emitStopTyping(chat._id);
      setIsTyping(false);
    }, 3000);
  };

  const handleSendImage = async (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert('Image must be less than 5MB');
        return;
      }

      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          const response = await api.post(`/api/chats/${chat._id}/messages`, {
            content: reader.result,
            type: 'image',
          });

          setMessages((prev) => [...prev, response.data]);
          if (socket) {
            socket.emit('new_message', response.data);
          }

          setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
          }, 50);
        } catch (err) {
          console.error('Error sending image message:', err);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSearchMessages = async (e) => {
    const val = e.target.value;
    setSearchQuery(val);

    if (!val.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const response = await api.get(`/api/chats/${chat._id}/search?q=${val}`);
      setSearchResults(response.data);
    } catch (err) {
      console.error('Error searching messages:', err);
    }
  };

  const scrollToMessage = (msgId) => {
    const element = document.getElementById(`msg-${msgId}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      element.classList.add('bg-emerald-500/20');
      setTimeout(() => {
        element.classList.remove('bg-emerald-500/20');
      }, 2000);
    }
  };

  const formatMessageTime = (dateStr) => {
    return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getChatTitle = () => {
    if (chat.isGroupChat) return chat.chatName;
    return otherUser ? otherUser.name : 'Chat';
  };

  const getChatSubtitle = () => {
    if (chat.isGroupChat) {
      if (isTypingNow) return typingText || 'typing...';
      return `${chat.users.length} members`;
    }
    if (isTypingNow) return typingText || 'typing...';
    if (isOtherUserOnline) return 'Online';
    // Show last seen
    const otherLastSeen = otherUser ? lastSeenMap[otherUser._id] : null;
    if (otherLastSeen) {
      const date = new Date(otherLastSeen);
      const now = new Date();
      if (date.toDateString() === now.toDateString()) {
        return `last seen today at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      }
      return `last seen ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    return 'Offline';
  };

  // Determine if a message has been read by other users
  const isMessageRead = (msg) => {
    if (chat.isGroupChat) {
      // In groups, check if more than 1 user has read it (sender is always in readBy)
      return msg.readBy.length > 1;
    }
    // In 1:1, check if readBy contains the other user
    return otherUser ? msg.readBy.includes(otherUser._id) : false;
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 relative">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onBack} className="md:hidden p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800">
            <ArrowLeft className="h-5 w-5" />
          </button>
          
          <div className="relative">
            <div className="h-10 w-10 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 border border-slate-100 dark:border-slate-700">
              {chat.isGroupChat && chat.avatar ? (
                <img src={chat.avatar} alt="Group Avatar" className="h-full w-full object-cover" />
              ) : otherUser && otherUser.avatar ? (
                <img src={otherUser.avatar} alt="Avatar" className="h-full w-full object-cover" />
              ) : chat.isGroupChat ? (
                <Users className="h-5 w-5 text-slate-400" />
              ) : (
                <User className="h-5 w-5 text-slate-400" />
              )}
            </div>
            {!chat.isGroupChat && isOtherUserOnline && (
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-green-500 dark:border-slate-900"></span>
            )}
          </div>
          
          <div className="min-w-0">
            <h4 className="font-semibold text-sm truncate">{getChatTitle()}</h4>
            <p className={`text-xs ${isTypingNow ? 'text-green-500 font-medium' : 'text-slate-400'}`}>
              {getChatSubtitle()}
            </p>
          </div>
        </div>

        {/* Action icons */}
        <div className="flex items-center gap-2">
          {!chat.isGroupChat && (
            <>
              <button
                onClick={() => onTriggerCall('voice', otherUser)}
                className="p-2 rounded-xl text-slate-500 hover:text-emerald-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                title="Voice Call"
              >
                <Phone className="h-4.5 w-4.5" />
              </button>
              <button
                onClick={() => onTriggerCall('video', otherUser)}
                className="p-2 rounded-xl text-slate-500 hover:text-emerald-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                title="Video Call"
              >
                <Video className="h-4.5 w-4.5" />
              </button>
            </>
          )}
          <button
            onClick={() => setShowSearch(!showSearch)}
            className={`p-2 rounded-xl transition-colors ${
              showSearch
                ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/20'
                : 'text-slate-500 hover:text-emerald-500 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title="Search Messages"
          >
            <Search className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Message Search Bar */}
      {showSearch && (
        <div className="p-3 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex flex-col gap-2 z-10">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search text in messages..."
                value={searchQuery}
                onChange={handleSearchMessages}
                className="block w-full rounded-xl border border-slate-100 bg-slate-50 py-2 pl-3 pr-8 text-sm focus:outline-none dark:border-slate-850 dark:bg-slate-800"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  className="absolute right-2.5 top-2.5 text-slate-400"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          {searchResults.length > 0 && (
            <div className="max-h-40 overflow-y-auto space-y-1 p-1 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
              {searchResults.map((msg) => (
                <div
                  key={msg._id}
                  onClick={() => scrollToMessage(msg._id)}
                  className="flex justify-between items-center p-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 cursor-pointer text-xs transition-colors"
                >
                  <span className="font-semibold text-slate-500">{msg.sender.name}:</span>
                  <span className="flex-1 px-2 truncate text-left">{msg.content}</span>
                  <span className="text-slate-400">{formatMessageTime(msg.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages Feed Container */}
      <div
        ref={listContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4"
      >
        {loadingMore && (
          <div className="flex justify-center p-2">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
          </div>
        )}

        {loadingMessages ? (
          <div className="flex flex-col items-center justify-center h-full">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-500 mb-2" />
            <p className="text-xs text-slate-400">Loading messages...</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <MessageSquare className="h-10 w-10 stroke-1 mb-2" />
            <p className="text-sm">Say hello! No messages yet.</p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isMe = msg.sender._id === user._id;
            const messageDate = new Date(msg.createdAt).toDateString();
            const prevMessageDate = index > 0 ? new Date(messages[index - 1].createdAt).toDateString() : null;
            const showDateHeader = messageDate !== prevMessageDate;

            return (
              <div key={msg._id} className="space-y-2">
                {/* Date separator */}
                {showDateHeader && (
                  <div className="flex justify-center my-4">
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold tracking-wide uppercase dark:bg-slate-900">
                      <Calendar className="h-3 w-3" />
                      {new Date(msg.createdAt).toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                )}

                {/* Message bubble */}
                <div
                  id={`msg-${msg._id}`}
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'} transition-colors duration-500 rounded-xl`}
                >
                  <div className={`flex gap-2 max-w-[75%] ${isMe ? 'flex-row-reverse' : ''}`}>
                    {/* Sender profile bubble on Group Chat */}
                    {chat.isGroupChat && !isMe && (
                      <div className="h-7 w-7 rounded-full overflow-hidden bg-slate-200 flex items-center justify-center shrink-0">
                        {msg.sender.avatar ? (
                          <img src={msg.sender.avatar} alt="Avatar" className="h-full w-full object-cover" />
                        ) : (
                          <User className="h-3 w-3 text-slate-400" />
                        )}
                      </div>
                    )}

                    <div className="flex flex-col">
                      {chat.isGroupChat && !isMe && (
                        <span className="text-[10px] text-slate-400 font-semibold px-2 mb-0.5">
                          {msg.sender.name}
                        </span>
                      )}

                      <div
                        className={`rounded-2xl px-4 py-2.5 shadow-sm text-sm relative ${
                          isMe
                            ? 'bg-emerald-500 text-white rounded-tr-none'
                            : 'bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 rounded-tl-none'
                        }`}
                      >
                        {/* Image message */}
                        {msg.type === 'image' ? (
                          <div className="rounded-lg overflow-hidden max-w-xs md:max-w-md">
                            <img src={msg.content} alt="Media" className="max-h-60 object-contain" />
                          </div>
                        ) : (
                          /* Text message */
                          <p className="whitespace-pre-wrap break-words pr-2">{msg.content}</p>
                        )}

                        <div className="flex items-center justify-end gap-1 mt-1 text-[9px] select-none text-right float-right">
                          <span className={isMe ? 'text-emerald-100' : 'text-slate-400'}>
                            {formatMessageTime(msg.createdAt)}
                          </span>
                          {isMe && (
                            <CheckCheck className={`h-3 w-3 ${isMessageRead(msg) ? 'text-sky-300' : 'text-emerald-200'}`} />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Typing indicator floating UI */}
      {isTypingNow && (
        <div className="absolute bottom-16 left-4 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 text-xs text-slate-400 shadow-md border border-slate-100 dark:border-slate-800">
          <div className="flex gap-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '0ms' }}></span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '150ms' }}></span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '300ms' }}></span>
          </div>
          <span>typing...</span>
        </div>
      )}

      {/* Message Input Area */}
      <form
        onSubmit={handleSend}
        className="px-4 py-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3 z-10"
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="p-2 rounded-xl text-slate-400 hover:text-emerald-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
          title="Send Image"
        >
          <Paperclip className="h-5 w-5" />
        </button>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleSendImage}
          accept="image/*"
          className="hidden"
        />

        <input
          type="text"
          value={inputText}
          onChange={handleInputChange}
          placeholder="Type a message..."
          className="flex-1 rounded-xl border border-slate-100 bg-slate-50 py-2.5 px-4 text-sm focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-850 dark:text-white dark:focus:bg-slate-900"
        />

        <button
          type="submit"
          disabled={!inputText.trim()}
          className="p-2.5 rounded-xl bg-emerald-500 text-white shadow-md hover:bg-emerald-600 focus:outline-none disabled:bg-slate-100 dark:disabled:bg-slate-850 disabled:text-slate-400 transition-colors shrink-0"
        >
          <Send className="h-4.5 w-4.5" />
        </button>
      </form>
    </div>
  );
};

export default ChatWindow;
