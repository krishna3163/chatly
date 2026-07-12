import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { MessageSquare, Users, Eye, ShoppingBag, Settings, User, LogOut } from 'lucide-react';
import ChatsTab from '../components/ChatsTab';
import ContactsTab from '../components/ContactsTab';
import MomentsTab from '../components/MomentsTab';
import ShopTab from '../components/ShopTab';
import ChatWindow from '../components/ChatWindow';
import CallWindow from '../components/CallWindow';
import { useNavigate } from 'react-router-dom';

const Dashboard = () => {
  const [activeTab, setActiveTab] = useState('chats'); // 'chats' | 'contacts' | 'moments' | 'wallet' | 'shop'
  const [activeChat, setActiveChat] = useState(null);
  
  // Call System State
  const [callState, setCallState] = useState(null); // null or { status: 'ringing_out' | 'ringing_in' | 'connected', otherUser, signalData, type: 'voice' | 'video' }

  const { user } = useAuth();
  const { socket, onlineUsers, setOnlineUsers } = useSocket();
  const navigate = useNavigate();

  // Listen to call events via socket
  useEffect(() => {
    if (!socket) return;

    // Incoming Call listener
    const handleIncomingCall = ({ from, signalData, type }) => {
      // If already in a call, notify caller that we are busy
      if (callState) {
        socket.emit('call_busy', { to: from._id });
        return;
      }

      setCallState({
        status: 'ringing_in',
        otherUser: from,
        signalData,
        type,
      });
    };

    socket.on('call_user', handleIncomingCall);

    return () => {
      socket.off('call_user', handleIncomingCall);
    };
  }, [socket, callState]);

  const handleStartChatFromContacts = (chat) => {
    setActiveChat(chat);
    setActiveTab('chats');
  };

  const handleTriggerCall = (type, otherUser) => {
    setCallState({
      status: 'ringing_out',
      otherUser,
      type,
    });
  };

  const handleCloseCall = () => {
    setCallState(null);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      
      {/* 1. Leftmost Icon Bar */}
      <div className="w-16 flex flex-col justify-between items-center py-4 bg-slate-900 text-slate-400 border-r border-slate-950 shrink-0 z-20">
        
        {/* Top icons */}
        <div className="flex flex-col gap-5 items-center w-full">
          {/* Logo / App Symbol */}
          <div className="h-10 w-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold text-lg mb-2">
            C
          </div>

          <button
            onClick={() => setActiveTab('chats')}
            className={`p-2 rounded-xl transition-all ${
              activeTab === 'chats' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'hover:bg-slate-800 hover:text-slate-200'
            }`}
            title="Chats"
          >
            <MessageSquare className="h-5.5 w-5.5" />
          </button>

          <button
            onClick={() => setActiveTab('contacts')}
            className={`p-2 rounded-xl transition-all ${
              activeTab === 'contacts' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'hover:bg-slate-800 hover:text-slate-200'
            }`}
            title="Contacts"
          >
            <Users className="h-5.5 w-5.5" />
          </button>

          <button
            onClick={() => setActiveTab('moments')}
            className={`p-2 rounded-xl transition-all ${
              activeTab === 'moments' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'hover:bg-slate-800 hover:text-slate-200'
            }`}
            title="Moments"
          >
            <Eye className="h-5.5 w-5.5" />
          </button>


          <button
            onClick={() => setActiveTab('shop')}
            className={`p-2 rounded-xl transition-all ${
              activeTab === 'shop' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'hover:bg-slate-800 hover:text-slate-200'
            }`}
            title="eCommerce Shop"
          >
            <ShoppingBag className="h-5.5 w-5.5" />
          </button>
        </div>

        {/* Bottom profile / config icons */}
        <div className="flex flex-col gap-4 items-center w-full">
          <button
            onClick={() => navigate('/profile')}
            className="p-1 rounded-full border border-slate-700 overflow-hidden h-9 w-9 bg-slate-800 flex items-center justify-center"
            title="Edit Profile Settings"
          >
            {user?.avatar ? (
              <img src={user.avatar} alt="Avatar" className="h-full w-full object-cover" />
            ) : (
              <User className="h-5 w-5 text-slate-400" />
            )}
          </button>
        </div>
      </div>

      {/* 2. Side List Column (width varies, hidden on mobile when chat is active) */}
      <div
        className={`w-full md:w-80 border-r border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 ${
          activeChat ? 'hidden md:flex flex-col' : 'flex flex-col'
        }`}
      >
        {activeTab === 'chats' && (
          <ChatsTab onSelectChat={setActiveChat} activeChatId={activeChat?._id} />
        )}
        {activeTab === 'contacts' && (
          <ContactsTab onStartChat={handleStartChatFromContacts} />
        )}
        {activeTab === 'moments' && <MomentsTab />}
        {activeTab === 'shop' && <ShopTab />}
      </div>

      {/* 3. Center Active Chat Window (fills rest of screen, shown on mobile if chat is active) */}
      <div
        className={`flex-1 h-full min-w-0 ${
          !activeChat ? 'hidden md:flex flex-col' : 'flex flex-col'
        }`}
      >
        {activeChat ? (
          <ChatWindow
            chat={activeChat}
            onBack={() => setActiveChat(null)}
            onTriggerCall={handleTriggerCall}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-450 p-6 text-center select-none">
            <div className="h-20 w-20 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-4">
              <MessageSquare className="h-10 w-10" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">Start Chatly Messaging</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm">
              Connect with your friends via real-time texts, voice/video calls, status moments, and sandbox eCommerce.
            </p>
          </div>
        )}
      </div>

      {/* 4. Fullscreen Calling Overlay */}
      {callState && (
        <CallWindow
          callState={callState}
          onCloseCall={handleCloseCall}
        />
      )}
    </div>
  );
};

export default Dashboard;
