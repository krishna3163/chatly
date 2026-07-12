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
  Image as ImageIcon,
  ArrowLeft,
  X,
  CheckCheck,
  MoreVertical,
  Loader2,
  Calendar,
  MessageSquare,
  Info,
  Download,
  Smile,
  FileText,
  PlusCircle,
  Check,
  Megaphone,
  Bell
} from 'lucide-react';

const ChatWindow = ({ chat, onBack, onTriggerCall, showGroupInfo, setShowGroupInfo }) => {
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
  
  // Pinned Message state (mocked or custom)
  const [pinnedMessage, setPinnedMessage] = useState({
    title: 'Pinned Message',
    content: 'Exam schedule.pdf',
    visible: chat?.isGroupChat || false
  });

  // Hover states for reactions
  const [activeReactionMenu, setActiveReactionMenu] = useState(null); // msgId
  
  // Notifications setting for group info
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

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
      const fetched = response.data.messages;
      const reversed = [...fetched].reverse();

      if (replace) {
        setMessages(reversed);
      } else {
        setMessages((prev) => [...reversed, ...prev]);
      }
      
      setTotalPages(response.data.totalPages);
      setPage(pageNum);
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
      setPinnedMessage({
        title: 'Pinned Message',
        content: chat?.isGroupChat ? 'Exam schedule.pdf' : 'Welcome to Chatly workspace!',
        visible: true
      });
      
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      }, 100);
    }
    return () => {
      setActiveChatId(null);
    };
  }, [chat?._id, fetchMessages, joinChat, setActiveChatId]);

  // Handle socket real-time events
  useEffect(() => {
    if (!socket || !chat?._id) return;

    const handleMessageReceived = (newMessage) => {
      const msgChatId = newMessage.chat?._id || newMessage.chat;
      if (msgChatId === chat._id) {
        setMessages((prev) => [...prev, newMessage]);
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 50);
        emitMessageRead(chat._id);
        api.put(`/api/chats/${chat._id}/read`).catch(console.error);
      }
    };

    const handleMessageEdited = ({ messageId, content, editedAt }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === messageId ? { ...msg, content, isEdited: true, editedAt } : msg
        )
      );
    };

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

    socket.on('message_received', handleMessageReceived);
    socket.on('message_edited', handleMessageEdited);
    socket.on('message_deleted', handleMessageDeleted);
    socket.on('reaction_added', handleReactionAdded);
    socket.on('reaction_removed', handleReactionRemoved);

    return () => {
      socket.off('message_received', handleMessageReceived);
      socket.off('message_edited', handleMessageEdited);
      socket.off('message_deleted', handleMessageDeleted);
      socket.off('reaction_added', handleReactionAdded);
      socket.off('reaction_removed', handleReactionRemoved);
    };
  }, [socket, chat?._id, emitMessageRead]);

  const handleScroll = () => {
    if (!listContainerRef.current || loadingMore || page >= totalPages) return;
    if (listContainerRef.current.scrollTop === 0) {
      const currentScrollHeight = listContainerRef.current.scrollHeight;
      fetchMessages(page + 1).then(() => {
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

  // Toggle reaction to a message (POST or DELETE)
  const handleToggleReaction = async (msgId, emoji) => {
    try {
      const msg = messages.find((m) => m._id === msgId);
      const userReactions = msg?.reactions?.[emoji] || [];
      const hasReacted = userReactions.includes(user._id);

      let updatedReactions;
      if (hasReacted) {
        const res = await api.delete(`/api/messages/${msgId}/reactions`);
        updatedReactions = res.data.reactions;
        if (socket) {
          socket.emit('reaction_removed', { chatId: chat._id, messageId: msgId, userId: user._id, reactions: updatedReactions });
        }
      } else {
        const res = await api.post(`/api/messages/${msgId}/reactions`, { emoji });
        updatedReactions = res.data.reactions;
        if (socket) {
          socket.emit('reaction_added', { chatId: chat._id, messageId: msgId, userId: user._id, emoji, reactions: updatedReactions });
        }
      }

      setMessages((prev) =>
        prev.map((m) => (m._id === msgId ? { ...m, reactions: updatedReactions } : m))
      );
    } catch (err) {
      console.error('Error toggling reaction:', err);
    } finally {
      setActiveReactionMenu(null);
    }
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
          console.error('Error sending image:', err);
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
      element.classList.add('bg-indigo-500/20');
      setTimeout(() => {
        element.classList.remove('bg-indigo-500/20');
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
      const onlineCount = chat.users.filter((u) => onlineUsers.has(u._id)).length;
      return `${chat.users.length} members, ${onlineCount} online`;
    }
    if (isTypingNow) return typingText || 'typing...';
    if (isOtherUserOnline) return 'Online';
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

  const isMessageRead = (msg) => {
    if (chat.isGroupChat) return msg.readBy.length > 1;
    return otherUser ? msg.readBy.includes(otherUser._id) : false;
  };

  // Generate HSL color for group users
  const getNameColor = (name) => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash % 360);
    return `hsl(${hue}, 75%, 65%)`;
  };

  // Render Reactions under bubble
  const renderReactions = (msg) => {
    if (!msg.reactions) return null;
    const reactionsObj = msg.reactions instanceof Map ? Object.fromEntries(msg.reactions) : msg.reactions;
    const entries = Object.entries(reactionsObj).filter(([emoji, users]) => users && users.length > 0);
    if (entries.length === 0) return null;

    return (
      <div className="flex flex-wrap gap-1 mt-1.5 select-none">
        {entries.map(([emoji, users]) => {
          const hasReacted = users.includes(user._id);
          return (
            <button
              key={emoji}
              onClick={() => handleToggleReaction(msg._id, emoji)}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs transition-all border ${
                hasReacted
                  ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-500 dark:bg-indigo-500/20 dark:border-indigo-500/40 dark:text-indigo-400 font-semibold'
                  : 'bg-slate-50 border-slate-200/50 hover:bg-slate-100 text-slate-500 dark:bg-[#2C2D3E] dark:border-slate-800 dark:hover:bg-[#35374E] dark:text-slate-400'
              }`}
            >
              <span>{emoji}</span>
              <span className="text-[10px]">{users.length}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex-1 flex h-full min-w-0 bg-[#F8FAFC] dark:bg-[#12131A] relative transition-colors duration-200">
      
      {/* Active Chat Column */}
      <div className="flex-1 flex flex-col h-full min-w-0 relative">
        
        {/* 1. Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-white dark:bg-[#161722] border-b border-slate-200 dark:border-slate-800 z-10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={onBack} className="md:hidden p-1.5 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <ArrowLeft className="h-5 w-5" />
            </button>
            
            <div className="relative cursor-pointer" onClick={() => setShowGroupInfo(!showGroupInfo)}>
              <div className="h-10 w-10 rounded-full overflow-hidden bg-slate-100 dark:bg-[#1C1D2A] flex items-center justify-center shrink-0 border border-slate-150 dark:border-slate-700">
                {chat.isGroupChat && chat.avatar ? (
                  <img src={chat.avatar} alt="Group Avatar" className="h-full w-full object-cover" />
                ) : otherUser && otherUser.avatar ? (
                  <img src={otherUser.avatar} alt="Avatar" className="h-full w-full object-cover" />
                ) : chat.isGroupChat ? (
                  <Users className="h-5 w-5 text-slate-450 dark:text-slate-400" />
                ) : (
                  <User className="h-5 w-5 text-slate-450 dark:text-slate-400" />
                )}
              </div>
              {!chat.isGroupChat && isOtherUserOnline && (
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-green-500 dark:border-[#161722]"></span>
              )}
            </div>
            
            <div className="min-w-0 cursor-pointer" onClick={() => setShowGroupInfo(!showGroupInfo)}>
              <h4 className="font-bold text-sm truncate text-slate-800 dark:text-slate-200">{getChatTitle()}</h4>
              <p className={`text-xs ${isTypingNow ? 'text-emerald-500 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                {getChatSubtitle()}
              </p>
            </div>
          </div>

          {/* Action icons */}
          <div className="flex items-center gap-1.5">
            {!chat.isGroupChat && (
              <>
                <button
                  onClick={() => onTriggerCall('voice', otherUser)}
                  className="p-2 rounded-xl text-slate-500 hover:text-indigo-500 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-[#252636] transition-colors"
                  title="Voice Call"
                >
                  <Phone className="h-4.5 w-4.5" />
                </button>
                <button
                  onClick={() => onTriggerCall('video', otherUser)}
                  className="p-2 rounded-xl text-slate-500 hover:text-indigo-500 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-[#252636] transition-colors"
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
                  ? 'text-indigo-500 bg-indigo-50 dark:bg-indigo-950/20'
                  : 'text-slate-500 hover:text-indigo-500 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-[#252636]'
              }`}
              title="Search Messages"
            >
              <Search className="h-4.5 w-4.5" />
            </button>
            {/* Info toggle button */}
            <button
              onClick={() => setShowGroupInfo(!showGroupInfo)}
              className={`p-2 rounded-xl transition-colors ${
                showGroupInfo
                  ? 'text-indigo-500 bg-indigo-50 dark:bg-indigo-950/20'
                  : 'text-slate-500 hover:text-indigo-500 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-[#252636]'
              }`}
              title={chat.isGroupChat ? 'Group Info' : 'Contact Info'}
            >
              <Info className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* 2. Message Search Bar */}
        {showSearch && (
          <div className="p-3 bg-white dark:bg-[#161722] border-b border-slate-200 dark:border-slate-800 flex flex-col gap-2 z-10 shrink-0">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="Search text in messages..."
                  value={searchQuery}
                  onChange={handleSearchMessages}
                  className="block w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-3 pr-8 text-sm focus:outline-none dark:border-slate-800 dark:bg-[#252636] dark:text-white"
                />
                {searchQuery && (
                  <button onClick={() => { setSearchQuery(''); setSearchResults([]); }} className="absolute right-2.5 top-2.5 text-slate-400">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            {searchResults.length > 0 && (
              <div className="max-h-40 overflow-y-auto space-y-1 p-1 bg-slate-50 dark:bg-[#1C1D2A] rounded-xl">
                {searchResults.map((msg) => (
                  <div
                    key={msg._id}
                    onClick={() => scrollToMessage(msg._id)}
                    className="flex justify-between items-center p-2 rounded-lg bg-white dark:bg-[#252636] hover:bg-indigo-50/50 dark:hover:bg-[#35374E]/30 cursor-pointer text-xs transition-colors"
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

        {/* 3. Pinned Message Banner */}
        {pinnedMessage.visible && (
          <div className="flex items-center justify-between px-4 py-2.5 bg-indigo-50/50 dark:bg-[#1E1F2C]/80 border-b border-indigo-100/30 dark:border-slate-800 shrink-0 z-10">
            <div className="flex items-center gap-2.5 min-w-0">
              <Megaphone className="h-4 w-4 text-indigo-500 shrink-0" />
              <div className="min-w-0 text-xs">
                <span className="font-bold text-indigo-500 block">{pinnedMessage.title}</span>
                <span className="text-slate-600 dark:text-slate-350 truncate block">{pinnedMessage.content}</span>
              </div>
            </div>
            <button
              onClick={() => setPinnedMessage({ ...pinnedMessage, visible: false })}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 4. Messages Feed Wallpaper Scroll Container */}
        <div
          ref={listContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 py-4 space-y-4 chat-doodle-bg"
          style={{
            backgroundImage: `radial-gradient(rgba(99, 102, 241, 0.04) 1.2px, transparent 1.2px)`,
            backgroundSize: '24px 24px',
            backgroundColor: document.body.classList.contains('dark') ? '#12131A' : '#F1F5F9'
          }}
        >
          {loadingMore && (
            <div className="flex justify-center p-2">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
            </div>
          )}

          {loadingMessages ? (
            <div className="flex flex-col items-center justify-center h-full">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-500 mb-2" />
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

              // Simple attachment detection based on name/extension
              const isZipFile = msg.content?.endsWith('.zip') || msg.media?.name?.endsWith('.zip');
              const isPdfFile = msg.content?.endsWith('.pdf') || msg.media?.name?.endsWith('.pdf');
              const isFileAttachment = isZipFile || isPdfFile || msg.type === 'document' || msg.type === 'file';

              return (
                <div key={msg._id} className="space-y-1">
                  {/* Date separator */}
                  {showDateHeader && (
                    <div className="flex justify-center my-4">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100/80 text-slate-500 text-[10px] font-bold tracking-wide uppercase dark:bg-[#1C1D2A] dark:text-slate-400">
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
                    className={`flex ${isMe ? 'justify-end' : 'justify-start'} transition-colors duration-500`}
                    onMouseEnter={() => setActiveReactionMenu(msg._id)}
                    onMouseLeave={() => setActiveReactionMenu(null)}
                  >
                    <div className={`flex gap-2.5 max-w-[75%] ${isMe ? 'flex-row-reverse' : ''} relative group`}>
                      
                      {/* Avatar for Group Chat */}
                      {chat.isGroupChat && !isMe && (
                        <div className="h-7 w-7 rounded-full overflow-hidden bg-slate-200 flex items-center justify-center shrink-0 border border-slate-200/50">
                          {msg.sender.avatar ? (
                            <img src={msg.sender.avatar} alt="Avatar" className="h-full w-full object-cover" />
                          ) : (
                            <User className="h-3.5 w-3.5 text-slate-400" />
                          )}
                        </div>
                      )}

                      <div className="flex flex-col">
                        {chat.isGroupChat && !isMe && (
                          <span
                            className="text-[10px] font-bold px-2 mb-0.5 select-none"
                            style={{ color: getNameColor(msg.sender.name) }}
                          >
                            {msg.sender.name}
                          </span>
                        )}

                        <div
                          className={`rounded-2xl px-4 py-2.5 shadow-sm text-sm relative ${
                            isMe
                              ? 'bg-indigo-600 text-white rounded-tr-none dark:bg-[#0E8C6A] dark:text-slate-100'
                              : 'bg-white text-slate-900 rounded-tl-none dark:bg-[#252636] dark:text-slate-100 border border-slate-150/40 dark:border-transparent'
                          }`}
                        >
                          {/* File Attachment Card */}
                          {isFileAttachment ? (
                            <div className="flex items-center gap-3.5 p-2 bg-slate-50 dark:bg-[#1E1F2C] rounded-xl border border-slate-100 dark:border-slate-800 text-slate-800 dark:text-slate-200 min-w-[220px]">
                              <div className="h-10 w-10 bg-indigo-500/10 text-indigo-500 dark:bg-emerald-500/10 dark:text-emerald-400 rounded-lg flex items-center justify-center shrink-0">
                                <FileText className="h-5.5 w-5.5" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <span className="font-bold text-xs truncate block">{msg.media?.name || msg.content}</span>
                                <span className="text-[10px] text-slate-400 block">{msg.media?.size ? `${(msg.media.size / 1024 / 1024).toFixed(1)} MB` : '12.4 MB'} • {isZipFile ? 'ZIP Archive' : 'PDF Document'}</span>
                              </div>
                              <button className="h-8 w-8 rounded-full hover:bg-slate-100 dark:hover:bg-[#252636] flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                                <Download className="h-4.5 w-4.5" />
                              </button>
                            </div>
                          ) : msg.type === 'image' ? (
                            <div className="rounded-lg overflow-hidden max-w-xs md:max-w-md">
                              <img src={msg.content} alt="Media" className="max-h-60 object-contain" />
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap break-words pr-2 leading-relaxed">{msg.content}</p>
                          )}

                          {/* Timestamp and receipts */}
                          <div className="flex items-center justify-end gap-1 mt-1 text-[9px] select-none text-right float-right">
                            <span className={isMe ? (document.body.classList.contains('dark') ? 'text-emerald-200' : 'text-indigo-200') : 'text-slate-400'}>
                              {formatMessageTime(msg.createdAt)}
                            </span>
                            {isMe && (
                              <CheckCheck className={`h-3.5 w-3.5 ${isMessageRead(msg) ? 'text-sky-300' : 'text-indigo-200 dark:text-emerald-300/60'}`} />
                            )}
                          </div>
                        </div>

                        {/* Reaction badge icons */}
                        {renderReactions(msg)}
                      </div>

                      {/* Floating reaction picker (appears on hover) */}
                      {activeReactionMenu === msg._id && !msg.isDeleted && (
                        <div className={`absolute -top-7 ${isMe ? 'left-0' : 'right-0'} z-20 flex items-center gap-1.5 p-1 bg-white dark:bg-[#1E1F2C] border border-slate-200 dark:border-slate-800 rounded-full shadow-lg transition-all animate-in fade-in slide-in-from-top-1`}>
                          {['👍', '🔥', '❤️', '😂', '😮', '😢'].map((emoji) => (
                            <button
                              key={emoji}
                              onClick={() => handleToggleReaction(msg._id, emoji)}
                              className="h-6 w-6 text-sm flex items-center justify-center hover:scale-125 transition-transform"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* 5. Typing Indicator */}
        {isTypingNow && (
          <div className="absolute bottom-16 left-4 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#161722] text-xs text-slate-400 shadow-md border border-slate-100 dark:border-slate-800">
            <div className="flex gap-0.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '0ms' }}></span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '150ms' }}></span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '300ms' }}></span>
            </div>
            <span>{typingText || 'typing...'}</span>
          </div>
        )}

        {/* 6. Message Input Area */}
        <form
          onSubmit={handleSend}
          className="px-4 py-3.5 bg-white dark:bg-[#161722] border-t border-slate-200 dark:border-slate-800 flex items-center gap-3 z-10 shrink-0"
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 rounded-xl text-slate-400 hover:text-indigo-500 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-[#252636] transition-colors shrink-0"
            title="Attach File"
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
            placeholder={`Message ${getChatTitle()}`}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-[#252636] dark:text-white dark:focus:bg-[#1C1D2A] transition-all"
          />

          <button
            type="button"
            className="p-2 rounded-xl text-slate-400 hover:text-indigo-500 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-[#252636] transition-colors shrink-0"
            title="Emojis"
          >
            <Smile className="h-5 w-5" />
          </button>

          {/* If there's input, show send arrow, otherwise microphone inside purple circle */}
          {inputText.trim() ? (
            <button
              type="submit"
              className="p-2.5 rounded-xl bg-indigo-600 text-white shadow-md hover:bg-indigo-700 transition-colors shrink-0"
            >
              <Send className="h-4.5 w-4.5" />
            </button>
          ) : (
            <button
              type="button"
              className="p-2.5 rounded-full bg-indigo-500 dark:bg-[#3F436C] text-white shadow-md hover:bg-indigo-600 transition-colors shrink-0 flex items-center justify-center h-10 w-10"
              title="Voice Message"
            >
              <Smile className="h-5 w-5 rotate-180 hidden" />
              {/* Using lucide Mic placeholder */}
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-mic"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>
            </button>
          )}
        </form>
      </div>

      {/* 7. Collapsible Right Info Panel (Column 4) */}
      {showGroupInfo && (
        <div className="w-80 h-full bg-white dark:bg-[#20212F] border-l border-slate-200 dark:border-slate-800 flex flex-col shrink-0 z-15 absolute md:relative right-0 top-0 shadow-lg md:shadow-none animate-in slide-in-from-right duration-250">
          
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <h3 className="font-bold text-sm text-slate-800 dark:text-white">{chat.isGroupChat ? 'Group Info' : 'Contact Info'}</h3>
            <button
              onClick={() => setShowGroupInfo(false)}
              className="p-1 text-slate-400 hover:text-slate-650 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#252636] rounded-lg transition-all"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {/* Avatar & Details */}
            <div className="flex flex-col items-center text-center gap-3">
              <div className="h-24 w-24 rounded-full overflow-hidden bg-slate-100 dark:bg-[#1E1F2C] border-2 border-slate-200 dark:border-slate-850 flex items-center justify-center shadow-sm shrink-0">
                {chat.isGroupChat && chat.avatar ? (
                  <img src={chat.avatar} alt="Group Avatar" className="h-full w-full object-cover" />
                ) : otherUser && otherUser.avatar ? (
                  <img src={otherUser.avatar} alt="Avatar" className="h-full w-full object-cover" />
                ) : chat.isGroupChat ? (
                  <Users className="h-10 w-10 text-slate-400" />
                ) : (
                  <User className="h-10 w-10 text-slate-400" />
                )}
              </div>
              <div>
                <h4 className="font-bold text-base text-slate-800 dark:text-white">{getChatTitle()}</h4>
                <p className="text-xs text-slate-400 mt-0.5">{getChatSubtitle()}</p>
              </div>
            </div>

            {/* Quick action buttons */}
            <div className="flex items-center justify-center gap-4 py-2">
              <button
                onClick={() => onTriggerCall('voice', otherUser)}
                className="flex flex-col items-center gap-1.5 p-2 rounded-xl text-slate-500 hover:text-indigo-500 hover:bg-slate-50 dark:text-slate-350 dark:hover:text-white dark:hover:bg-[#252636] transition-all min-w-[56px]"
              >
                <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-[#252636] flex items-center justify-center text-slate-650 dark:text-slate-300">
                  <Phone className="h-4.5 w-4.5" />
                </div>
                <span className="text-[10px] font-semibold">Call</span>
              </button>
              <button
                onClick={() => onTriggerCall('video', otherUser)}
                className="flex flex-col items-center gap-1.5 p-2 rounded-xl text-slate-500 hover:text-indigo-500 hover:bg-slate-50 dark:text-slate-350 dark:hover:text-white dark:hover:bg-[#252636] transition-all min-w-[56px]"
              >
                <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-[#252636] flex items-center justify-center text-slate-650 dark:text-slate-300">
                  <Video className="h-4.5 w-4.5" />
                </div>
                <span className="text-[10px] font-semibold">Video</span>
              </button>
              <button className="flex flex-col items-center gap-1.5 p-2 rounded-xl text-slate-500 hover:text-indigo-500 hover:bg-slate-50 dark:text-slate-350 dark:hover:text-white dark:hover:bg-[#252636] transition-all min-w-[56px]">
                <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-[#252636] flex items-center justify-center text-slate-650 dark:text-slate-300">
                  <PlusCircle className="h-4.5 w-4.5" />
                </div>
                <span className="text-[10px] font-semibold">Add</span>
              </button>
              <button
                onClick={() => setShowSearch(true)}
                className="flex flex-col items-center gap-1.5 p-2 rounded-xl text-slate-500 hover:text-indigo-500 hover:bg-slate-50 dark:text-slate-350 dark:hover:text-white dark:hover:bg-[#252636] transition-all min-w-[56px]"
              >
                <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-[#252636] flex items-center justify-center text-slate-650 dark:text-slate-300">
                  <Search className="h-4.5 w-4.5" />
                </div>
                <span className="text-[10px] font-semibold">Search</span>
              </button>
            </div>

            {/* Description / Status message */}
            <div className="space-y-1.5 pt-2">
              <span className="text-[10px] uppercase font-bold text-slate-450 dark:text-slate-500 tracking-wider">Description</span>
              <p className="text-xs text-slate-600 dark:text-slate-350 leading-relaxed bg-slate-50/50 dark:bg-[#1C1D2A] p-3 rounded-xl border border-slate-100/30 dark:border-transparent">
                {chat.isGroupChat
                  ? 'Group for sharing notes, resources and discussing topics.'
                  : (otherUser?.bio || 'No status text.')}
              </p>
            </div>

            {/* Media & Links */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2 text-xs">
              <button className="w-full py-3 flex items-center justify-between text-slate-600 hover:text-slate-850 dark:text-slate-350 dark:hover:text-white">
                <span className="font-semibold">Media, Links and Files</span>
                <span className="text-slate-400 font-bold">342 &gt;</span>
              </button>
              <button className="w-full py-3 flex items-center justify-between text-slate-600 hover:text-slate-850 dark:text-slate-350 dark:hover:text-white">
                <span className="font-semibold">Pinned Messages</span>
                <span className="text-slate-400 font-bold">8 &gt;</span>
              </button>
            </div>

            {/* Notifications Toggle */}
            <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-[#1C1D2A] rounded-xl text-xs border border-slate-150/45 dark:border-transparent">
              <div className="flex items-center gap-2.5 text-slate-650 dark:text-slate-350 font-semibold">
                <Bell className="h-4 w-4 text-slate-400" />
                <span>Mute Notifications</span>
              </div>
              <button
                onClick={() => setNotificationsEnabled(!notificationsEnabled)}
                className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors duration-300 ${
                  !notificationsEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${
                    !notificationsEnabled ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Members Section (Group only) */}
            {chat.isGroupChat && (
              <div className="space-y-3 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-slate-450 dark:text-slate-500 tracking-wider">Members</span>
                  <button className="text-[10px] text-indigo-500 font-bold hover:underline">Add Members</button>
                </div>
                <div className="space-y-2.5">
                  {chat.users.map((member, index) => {
                    const isOnline = onlineUsers.has(member._id);
                    const isOwner = index === 0;
                    const isAdmin = index === 1;

                    return (
                      <div key={member._id} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-8 w-8 rounded-full overflow-hidden bg-slate-150 flex items-center justify-center shrink-0 border border-slate-100 dark:border-slate-800">
                            {member.avatar ? (
                              <img src={member.avatar} alt={member.name} className="h-full w-full object-cover" />
                            ) : (
                              <User className="h-4 w-4 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold block truncate text-slate-750 dark:text-slate-200">
                              {member.name} {member._id === user._id && '(You)'}
                            </span>
                            <span className={`text-[9px] font-medium block ${isOnline ? 'text-emerald-500' : 'text-slate-400'}`}>
                              {isOnline ? 'Online' : 'Offline'}
                            </span>
                          </div>
                        </div>

                        {/* Role tag */}
                        {(isOwner || isAdmin) && (
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                            isOwner
                              ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                              : 'bg-indigo-500/10 text-indigo-500 border border-indigo-500/20'
                          }`}>
                            {isOwner ? 'Owner' : 'Admin'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatWindow;
