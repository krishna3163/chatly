import React, { useState, useEffect } from 'react';
import { api, useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { MessageSquare, Users, User, Search, PlusCircle, QrCode, Plus, Edit2 } from 'lucide-react';
import GroupModal from './GroupModal';

const ChatsTab = ({ onSelectChat, activeChatId }) => {
  const [chats, setChats] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'unread' | 'groups' | 'channels' | 'bots'
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const { user } = useAuth();
  const { onlineUsers, socket, isTypingInChat, getTypingText } = useSocket();

  const fetchChats = async () => {
    try {
      const response = await api.get('/api/chats');
      if (Array.isArray(response.data)) {
        setChats(response.data);
      } else {
        console.error('Expected array for chats, but got:', response.data);
        setChats([]);
      }
    } catch (error) {
      console.error('Error fetching chats:', error);
      setChats([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchContacts = async () => {
    try {
      const response = await api.get('/api/users/contacts');
      setContacts(response.data);
    } catch (error) {
      console.error('Error fetching contacts:', error);
    }
  };

  useEffect(() => {
    fetchChats();
    fetchContacts();
  }, []);

  // Listen to incoming real-time messages to update the chat preview snippet
  useEffect(() => {
    if (!socket) return;

    const handleMessageReceived = (newMessage) => {
      fetchChats();
    };

    socket.on('message_received', handleMessageReceived);
    socket.on('connected', fetchChats);

    return () => {
      socket.off('message_received', handleMessageReceived);
      socket.off('connected', fetchChats);
    };
  }, [socket]);

  const getChatDetails = (chat) => {
    if (chat.isGroupChat) {
      return {
        name: chat.chatName,
        avatar: chat.avatar,
        isOnline: false,
      };
    }

    const otherUser = chat.users.find((u) => u._id !== user._id);
    return {
      name: otherUser ? otherUser.name : 'Unknown User',
      avatar: otherUser ? otherUser.avatar : '',
      isOnline: otherUser ? onlineUsers.has(otherUser._id) : false,
      otherUser,
    };
  };

  const handleGroupCreated = (newGroupChat) => {
    setChats([newGroupChat, ...chats]);
    onSelectChat(newGroupChat);
  };

  // Get unread count for a chat
  const getUnreadCount = (chat) => {
    if (!chat.unreadCount || !user?._id) return 0;
    if (chat.unreadCount instanceof Map) {
      return chat.unreadCount.get(user._id.toString()) || 0;
    }
    return chat.unreadCount[user._id] || 0;
  };

  const filteredChats = chats.filter((chat) => {
    const details = getChatDetails(chat);
    
    // Search Term filter
    const matchesSearch = details.name.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;

    // Active Category Filter (matching pills)
    if (activeFilter === 'unread') {
      return getUnreadCount(chat) > 0;
    }
    if (activeFilter === 'groups') {
      return chat.isGroupChat;
    }
    if (activeFilter === 'channels') {
      // Mock category (e.g. contains 'channel')
      return details.name.toLowerCase().includes('channel');
    }
    if (activeFilter === 'bots') {
      // Mock category (e.g. contains 'bot')
      return details.name.toLowerCase().includes('bot');
    }
    return true;
  });

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  // Filter list of contacts to show in the Statuses carousel
  const statusContacts = contacts.slice(0, 10); // Display top 10 contacts

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#1C1D2A] transition-colors duration-200">
      
      {/* 1. Header (Responsive options) */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100 dark:border-slate-800">
        {/* Desktop title: All Chats. Mobile title: Chats */}
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white hidden md:block">All Chats</h2>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white md:hidden">Chats</h2>
        
        <div className="flex items-center gap-2">
          {/* Scan code icon (mobile only) */}
          <button className="md:hidden p-1.5 text-slate-500 hover:text-indigo-500 dark:text-slate-400 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-50 dark:hover:bg-[#252636] transition-colors">
            <QrCode className="h-5 w-5" />
          </button>
          
          <button
            onClick={() => setIsGroupModalOpen(true)}
            className="p-1.5 text-slate-500 hover:text-indigo-500 dark:text-slate-400 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-50 dark:hover:bg-[#252636] transition-colors"
            title="Create Group Chat"
          >
            <PlusCircle className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* 2. Search Input */}
      <div className="px-3 pt-3 pb-1">
        <div className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
            <Search className="h-4 w-4" />
          </div>
          <input
            type="text"
            placeholder="Search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full rounded-xl border border-slate-100 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-[#252636] dark:text-white dark:focus:bg-[#1E1F2C] transition-all"
          />
        </div>
      </div>

      {/* 3. Active Statuses Scroll Carousel (Mobile Only) */}
      <div className="md:hidden px-4 py-3 flex gap-4 overflow-x-auto scrollbar-none shrink-0">
        {/* User's own status bubble */}
        <div className="flex flex-col items-center gap-1 shrink-0 cursor-pointer">
          <div className="relative">
            <div className="h-14 w-14 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-150 flex items-center justify-center">
              {user?.avatar ? (
                <img src={user.avatar} alt="My Status" className="h-full w-full object-cover" />
              ) : (
                <User className="h-6 w-6 text-slate-400" />
              )}
            </div>
            {/* Blue Plus badge at bottom-right */}
            <span className="absolute bottom-0 right-0 h-4.5 w-4.5 rounded-full border-2 border-white dark:border-[#1C1D2A] bg-blue-500 flex items-center justify-center text-white text-[10px] font-bold">
              <Plus className="h-3 w-3 stroke-[3px]" />
            </span>
          </div>
          <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 truncate max-w-[60px]">My Status</span>
        </div>

        {/* Contacts Statuses bubbles */}
        {statusContacts.map((contact) => {
          const isOnline = onlineUsers.has(contact._id);
          return (
            <div
              key={contact._id}
              onClick={async () => {
                try {
                  const res = await api.post('/api/chats', { userId: contact._id });
                  onSelectChat(res.data);
                } catch (err) {
                  console.error('Error starting chat:', err);
                }
              }}
              className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
            >
              <div className="relative">
                {/* Active colorful rings: emerald/purple ring for online users */}
                <div className={`h-14 w-14 rounded-full p-0.5 border-2 ${
                  isOnline ? 'border-emerald-500' : 'border-slate-200 dark:border-slate-800'
                }`}>
                  <div className="h-full w-full rounded-full overflow-hidden bg-slate-150 flex items-center justify-center">
                    {contact.avatar ? (
                      <img src={contact.avatar} alt={contact.name} className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-6 w-6 text-slate-400" />
                    )}
                  </div>
                </div>
                {isOnline && (
                  <span className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-[#1C1D2A] bg-emerald-500"></span>
                )}
              </div>
              <span className="text-[10px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-[60px]">{contact.name.split(' ')[0]}</span>
            </div>
          );
        })}
      </div>

      {/* 4. Filter Pills (Mobile Only) */}
      <div className="md:hidden px-4 pb-3 pt-1 flex gap-2 overflow-x-auto scrollbar-none shrink-0">
        {[
          { id: 'all', label: 'All' },
          { id: 'unread', label: 'Unread' },
          { id: 'groups', label: 'Groups' },
          { id: 'channels', label: 'Channels' },
          { id: 'bots', label: 'Bots' },
        ].map((pill) => {
          const isActive = activeFilter === pill.id;
          return (
            <button
              key={pill.id}
              onClick={() => setActiveFilter(pill.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-[#252636] dark:text-slate-400 dark:hover:bg-[#2F3146]'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* 5. Chats List */}
      <div className="flex-1 overflow-y-auto px-2 space-y-1">
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 animate-pulse">
                <div className="h-11 w-11 rounded-full bg-slate-200 dark:bg-slate-800"></div>
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/3 bg-slate-200 dark:bg-slate-800 rounded"></div>
                  <div className="h-3 w-3/4 bg-slate-200 dark:bg-slate-800 rounded"></div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <MessageSquare className="h-10 w-10 stroke-1 mb-2 text-slate-300 dark:text-slate-700" />
            <p className="text-sm">No chats found</p>
            <p className="text-xs mt-1 text-center px-4">Create a group or search a different filter.</p>
          </div>
        ) : (
          filteredChats.map((chat) => {
            const details = getChatDetails(chat);
            const isSelected = chat._id === activeChatId;

            return (
              <div
                key={chat._id}
                onClick={() => onSelectChat(chat)}
                className={`flex items-center gap-3.5 p-3 rounded-2xl cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-indigo-600/10 dark:bg-[#3F436C]/40 border-l-4 border-indigo-600'
                    : 'hover:bg-slate-50 dark:hover:bg-[#252636]/65 border-l-4 border-transparent'
                }`}
              >
                {/* Avatar */}
                <div className="relative">
                  <div className="h-11 w-11 rounded-full overflow-hidden bg-slate-100 dark:bg-[#1E1F2C] flex items-center justify-center shrink-0 border border-slate-100 dark:border-slate-700">
                    {details.avatar ? (
                      <img src={details.avatar} alt={details.name} className="h-full w-full object-cover" />
                    ) : chat.isGroupChat ? (
                      <Users className={`h-5.5 w-5.5 ${isSelected ? 'text-indigo-500' : 'text-slate-450 dark:text-slate-400'}`} />
                    ) : (
                      <User className={`h-5.5 w-5.5 ${isSelected ? 'text-indigo-500' : 'text-slate-450 dark:text-slate-400'}`} />
                    )}
                  </div>
                  {/* Online Status Dot */}
                  {details.isOnline && (
                    <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-green-500 dark:border-[#1C1D2A]"></span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-baseline mb-1">
                    <h4 className="font-bold text-sm truncate text-slate-800 dark:text-slate-200">{details.name}</h4>
                    <span className="text-[10px] shrink-0 text-slate-400 dark:text-slate-500 font-semibold">
                      {formatTime(chat.latestMessage?.createdAt || chat.updatedAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-xs truncate flex-1 text-slate-500 dark:text-slate-450">
                      {isTypingInChat(chat._id) ? (
                        <span className="text-emerald-500 dark:text-emerald-400 font-bold">{getTypingText(chat._id) || 'typing...'}</span>
                      ) : chat.latestMessage ? (
                        <>
                          <span className="font-semibold">{chat.latestMessage.sender._id === user._id ? 'You: ' : `${chat.latestMessage.sender.name}: `}</span>
                          {chat.latestMessage.isDeleted ? (
                            <span className="italic">This message was deleted</span>
                          ) : chat.latestMessage.type === 'image' ? (
                            '📷 Image'
                          ) : chat.latestMessage.type === 'video' ? (
                            '🎥 Video'
                          ) : chat.latestMessage.type === 'voice' ? (
                            '🎤 Voice message'
                          ) : chat.latestMessage.type === 'audio' ? (
                            '🎵 Audio'
                          ) : chat.latestMessage.type === 'document' ? (
                            '📄 Document'
                          ) : chat.latestMessage.type === 'gif' ? (
                            'GIF'
                          ) : (
                            chat.latestMessage.content
                          )}
                        </>
                      ) : (
                        <span className="italic text-slate-400 dark:text-slate-650">No messages yet</span>
                      )}
                    </p>
                    {(() => {
                      const unread = getUnreadCount(chat);
                      return unread > 0 ? (
                        <span className="shrink-0 min-w-[20px] h-5 flex items-center justify-center rounded-full bg-emerald-500 text-white text-[10px] font-bold px-1.5 shadow-sm">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      ) : null;
                    })()}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 6. Floating Action Button (Mobile Only) */}
      <button
        onClick={() => setIsGroupModalOpen(true)}
        className="md:hidden fixed bottom-20 right-5 h-14 w-14 rounded-full bg-indigo-500 text-white flex items-center justify-center shadow-lg hover:bg-indigo-600 transition-colors z-20"
        title="New Chat"
      >
        <Edit2 className="h-5 w-5" />
      </button>

      <GroupModal
        isOpen={isGroupModalOpen}
        onClose={() => setIsGroupModalOpen(false)}
        contacts={contacts}
        onGroupCreated={handleGroupCreated}
      />
    </div>
  );
};

export default ChatsTab;
