import React, { useState, useEffect } from 'react';
import { api, useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { MessageSquare, Users, User, Search, PlusCircle } from 'lucide-react';
import GroupModal from './GroupModal';

const ChatsTab = ({ onSelectChat, activeChatId }) => {
  const [chats, setChats] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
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
      // Refresh the chat list so the latest message updates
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

  const filteredChats = chats.filter((chat) => {
    const details = getChatDetails(chat);
    return details.name.toLowerCase().includes(searchTerm.toLowerCase());
  });

  // Get unread count for a chat
  const getUnreadCount = (chat) => {
    if (!chat.unreadCount || !user?._id) return 0;
    // unreadCount can be a Map object or a plain object depending on response
    if (chat.unreadCount instanceof Map) {
      return chat.unreadCount.get(user._id.toString()) || 0;
    }
    return chat.unreadCount[user._id] || 0;
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    
    // If today, show time
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    
    // Otherwise show date
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900">
      {/* Title & Plus Actions */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100 dark:border-slate-800">
        <h2 className="text-xl font-bold">Chats</h2>
        <button
          onClick={() => setIsGroupModalOpen(true)}
          className="p-1 text-slate-500 hover:text-emerald-500 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          title="Create Group Chat"
        >
          <PlusCircle className="h-6 w-6" />
        </button>
      </div>

      {/* Search Input */}
      <div className="p-3">
        <div className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
            <Search className="h-4 w-4" />
          </div>
          <input
            type="text"
            placeholder="Search chats..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full rounded-xl border border-slate-100 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-850 dark:text-white dark:focus:bg-slate-900"
          />
        </div>
      </div>

      {/* Chats List */}
      <div className="flex-1 overflow-y-auto px-2 space-y-1">
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 animate-pulse">
                <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-slate-800"></div>
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/3 bg-slate-200 dark:bg-slate-800 rounded"></div>
                  <div className="h-3 w-3/4 bg-slate-200 dark:bg-slate-800 rounded"></div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <MessageSquare className="h-10 w-10 stroke-1 mb-2" />
            <p className="text-sm">No chats yet</p>
            <p className="text-xs mt-1 text-center px-4">Go to the Contacts tab to start a conversation.</p>
          </div>
        ) : (
          filteredChats.map((chat) => {
            const details = getChatDetails(chat);
            const isSelected = chat._id === activeChatId;

            return (
              <div
                key={chat._id}
                onClick={() => onSelectChat(chat)}
                className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/10'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                {/* Avatar */}
                <div className="relative">
                  <div className="h-11 w-11 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 border border-slate-100 dark:border-slate-700">
                    {details.avatar ? (
                      <img src={details.avatar} alt={details.name} className="h-full w-full object-cover" />
                    ) : chat.isGroupChat ? (
                      <Users className={`h-5 w-5 ${isSelected ? 'text-white' : 'text-slate-400'}`} />
                    ) : (
                      <User className={`h-5 w-5 ${isSelected ? 'text-white' : 'text-slate-400'}`} />
                    )}
                  </div>
                  {/* Online Status Dot */}
                  {details.isOnline && (
                    <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-green-500 dark:border-slate-900"></span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-baseline mb-0.5">
                    <h4 className="font-semibold text-sm truncate">{details.name}</h4>
                    <span className={`text-xs shrink-0 ${isSelected ? 'text-emerald-100' : 'text-slate-400 dark:text-slate-500'}`}>
                      {formatTime(chat.latestMessage?.createdAt || chat.updatedAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <p className={`text-xs truncate flex-1 ${isSelected ? 'text-emerald-50' : 'text-slate-500 dark:text-slate-400'}`}>
                      {isTypingInChat(chat._id) ? (
                        <span className="text-emerald-500 font-medium">{getTypingText(chat._id) || 'typing...'}</span>
                      ) : chat.latestMessage ? (
                        <>
                          {chat.latestMessage.sender._id === user._id ? 'You: ' : `${chat.latestMessage.sender.name}: `}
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
                        <span className="italic">No messages yet</span>
                      )}
                    </p>
                    {(() => {
                      const unread = getUnreadCount(chat);
                      return unread > 0 && !isSelected ? (
                        <span className="shrink-0 min-w-[20px] h-5 flex items-center justify-center rounded-full bg-emerald-500 text-white text-[10px] font-bold px-1.5">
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
