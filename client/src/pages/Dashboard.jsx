import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  MessageSquare,
  Users,
  Eye,
  ShoppingBag,
  Settings,
  User,
  LogOut,
  Phone,
  Radio,
  Bot,
  Bookmark,
  Folder,
  Moon,
  Sun,
  Camera,
  Check,
  AlertTriangle,
  QrCode,
  Compass,
  ArrowLeft
} from 'lucide-react';
import ChatsTab from '../components/ChatsTab';
import ContactsTab from '../components/ContactsTab';
import MomentsTab from '../components/MomentsTab';
import ShopTab from '../components/ShopTab';
import ChatWindow from '../components/ChatWindow';
import CallWindow from '../components/CallWindow';
import { useNavigate } from 'react-router-dom';

// Simple Settings Tab rendered inline for a premium feel
const SettingsTabInline = () => {
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [statusText, setStatusText] = useState(user?.statusText || 'Available');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const fileInputRef = useRef = React.createRef();

  useEffect(() => {
    if (user) {
      setName(user.name);
      setBio(user.bio);
      setStatusText(user.statusText);
      setAvatar(user.avatar);
    }
  }, [user]);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        return setError('Image size must be less than 2MB');
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatar(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Name cannot be empty');
    setLoading(true);
    setError('');
    setSuccess(false);
    try {
      await updateProfile({ name, bio, statusText, avatar });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Error updating profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#1C1D2A]">
      <div className="px-4 py-4 border-b border-slate-100 dark:border-slate-800">
        <h2 className="text-xl font-bold">Settings</h2>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {error && (
          <div className="flex items-center gap-2 p-3 text-xs bg-red-500/10 text-red-500 rounded-xl">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="flex items-center gap-2 p-3 text-xs bg-emerald-500/10 text-emerald-500 rounded-xl">
            <Check className="h-4 w-4 shrink-0" />
            <span>Profile updated successfully!</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex flex-col items-center gap-2">
            <div className="relative group">
              <div className="h-20 w-20 rounded-full overflow-hidden border-2 border-emerald-500 bg-slate-150 dark:bg-slate-800 flex items-center justify-center">
                {avatar ? (
                  <img src={avatar} alt="Avatar" className="h-full w-full object-cover" />
                ) : (
                  <User className="h-8 w-8 text-slate-400" />
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 p-1.5 rounded-full bg-emerald-500 text-white hover:bg-emerald-600 transition-colors shadow-md"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleImageChange}
                accept="image/*"
                className="hidden"
              />
            </div>
            <span className="text-xs text-slate-400">Allowed JPG, PNG. Max 2MB</span>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-400">Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-100 rounded-xl bg-slate-50 focus:outline-none dark:border-slate-800 dark:bg-slate-850 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-400">Status Text</label>
            <input
              type="text"
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-100 rounded-xl bg-slate-50 focus:outline-none dark:border-slate-800 dark:bg-slate-850 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-400">Bio</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows="3"
              className="w-full px-3 py-2 text-sm border border-slate-100 rounded-xl bg-slate-50 focus:outline-none dark:border-slate-800 dark:bg-slate-850 dark:text-white resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 text-sm font-semibold text-white bg-emerald-500 rounded-xl hover:bg-emerald-600 focus:outline-none transition-colors"
          >
            {loading ? 'Saving...' : 'Save Settings'}
          </button>
        </form>

        <button
          onClick={async () => {
            await logout();
            navigate('/login');
          }}
          className="w-full py-2 flex items-center justify-center gap-2 text-sm font-semibold text-red-500 border border-red-500/20 rounded-xl hover:bg-red-500/5 transition-colors mt-6"
        >
          <LogOut className="h-4 w-4" />
          Logout Account
        </button>
      </div>
    </div>
  );
};

const Dashboard = () => {
  const [activeTab, setActiveTab] = useState('chats'); // 'chats' | 'calls' | 'communities' | 'channels' | 'bots' | 'contacts' | 'saved' | 'files' | 'settings' | 'moments' | 'shop'
  const [activeChat, setActiveChat] = useState(null);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [darkMode, setDarkMode] = useState(document.body.classList.contains('dark'));
  
  // Call System State
  const [callState, setCallState] = useState(null);

  const { user } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  // Initialize Theme
  useEffect(() => {
    const localTheme = localStorage.getItem('theme');
    if (localTheme === 'dark' || (!localTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.body.classList.add('dark');
      setDarkMode(true);
    } else {
      document.body.classList.remove('dark');
      setDarkMode(false);
    }
  }, []);

  const toggleDarkMode = () => {
    if (document.body.classList.contains('dark')) {
      document.body.classList.remove('dark');
      localStorage.setItem('theme', 'light');
      setDarkMode(false);
    } else {
      document.body.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      setDarkMode(true);
    }
  };

  // Listen to call events via socket
  useEffect(() => {
    if (!socket) return;

    const handleIncomingCall = ({ from, signalData, type }) => {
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

  // Sidebar Menu Items for Desktop
  const menuItems = [
    { id: 'chats', label: 'Chats', icon: MessageSquare, badge: 5 },
    { id: 'calls', label: 'Calls', icon: Phone },
    { id: 'communities', label: 'Communities', icon: Users },
    { id: 'channels', label: 'Channels', icon: Radio },
    { id: 'bots', label: 'Bots', icon: Bot },
    { id: 'contacts', label: 'Contacts', icon: User },
    { id: 'saved', label: 'Saved Messages', icon: Bookmark },
    { id: 'files', label: 'Files', icon: Folder },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B0D14] dark:text-slate-100 transition-colors duration-200">
      
      {/* 1. Desktop Left Sidebar */}
      <div className="hidden md:flex w-60 flex-col justify-between bg-white dark:bg-[#161722] border-r border-slate-200 dark:border-slate-800 p-4 shrink-0 z-20">
        
        {/* Top: WeChat-style Logo */}
        <div className="flex flex-col gap-6 w-full">
          <div className="flex items-center gap-3 px-2 py-1">
            <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
              <MessageSquare className="h-5.5 w-5.5 fill-white" />
            </div>
            <span className="font-bold text-lg tracking-wide text-slate-800 dark:text-white">Chatly</span>
          </div>

          {/* Navigation Menu */}
          <nav className="flex flex-col gap-1 w-full">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id !== 'chats') setActiveChat(null);
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-indigo-600/10 text-indigo-600 dark:bg-[#3F436C]/40 dark:text-indigo-400'
                      : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1C1D2A]'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.5px]' : 'stroke-2'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className="h-5 min-w-[20px] px-1.5 flex items-center justify-center text-[10px] font-bold rounded-full bg-emerald-500 text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom: Sun/Moon Dark Mode Toggle */}
        <div className="flex flex-col gap-3 w-full border-t border-slate-100 dark:border-slate-800 pt-4">
          <div className="flex items-center justify-between px-3 py-2 bg-slate-50 dark:bg-[#1C1D2A] rounded-xl text-sm">
            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400 font-semibold">
              {darkMode ? <Moon className="h-4.5 w-4.5" /> : <Sun className="h-4.5 w-4.5" />}
              <span>Dark Mode</span>
            </div>
            <button
              onClick={toggleDarkMode}
              className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors duration-300 ${
                darkMode ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${
                  darkMode ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Inline Profile Info Footer */}
          <div className="flex items-center gap-3 px-2 py-1">
            <div className="h-9 w-9 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100">
              {user?.avatar ? (
                <img src={user.avatar} alt="Avatar" className="h-full w-full object-cover" />
              ) : (
                <User className="h-4 w-4 text-slate-400 m-auto mt-2" />
              )}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-semibold text-xs truncate">{user?.name}</span>
              <span className="text-[10px] text-emerald-500 font-medium">Online</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main Layout Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        <div className="flex-1 flex h-full min-w-0">
          
          {/* Column 2: Tab Content List (width md:w-80, hidden on mobile if chat is active) */}
          <div
            className={`w-full md:w-80 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1C1D2A] shrink-0 ${
              activeChat ? 'hidden md:flex flex-col h-full' : 'flex flex-col h-full'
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
            {activeTab === 'settings' && <SettingsTabInline />}
            
            {/* Dummy panels to match reference image */}
            {['calls', 'communities', 'channels', 'bots', 'saved', 'files'].includes(activeTab) && (
              <div className="flex flex-col h-full items-center justify-center p-6 text-center text-slate-400 dark:text-slate-500">
                <div className="h-14 w-14 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-3">
                  {activeTab === 'calls' && <Phone className="h-6 w-6" />}
                  {activeTab === 'communities' && <Users className="h-6 w-6" />}
                  {activeTab === 'channels' && <Radio className="h-6 w-6" />}
                  {activeTab === 'bots' && <Bot className="h-6 w-6" />}
                  {activeTab === 'saved' && <Bookmark className="h-6 w-6" />}
                  {activeTab === 'files' && <Folder className="h-6 w-6" />}
                </div>
                <h4 className="font-bold text-sm text-slate-800 dark:text-white capitalize">{activeTab} tab</h4>
                <p className="text-xs mt-1">This screen is ready and configured. Start messaging or check chats tab.</p>
              </div>
            )}
          </div>

          {/* Column 3: Active Chat Window */}
          <div
            className={`flex-1 h-full min-w-0 ${
              !activeChat ? 'hidden md:flex flex-col h-full' : 'flex flex-col h-full'
            }`}
          >
            {activeChat ? (
              <ChatWindow
                chat={activeChat}
                onBack={() => setActiveChat(null)}
                onTriggerCall={handleTriggerCall}
                showGroupInfo={showGroupInfo}
                setShowGroupInfo={setShowGroupInfo}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 dark:bg-[#12131A] text-slate-400 p-6 text-center select-none">
                <div className="h-20 w-20 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-4">
                  <MessageSquare className="h-10 w-10 fill-indigo-500/20" />
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">Start Chatly Messaging</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm">
                  Connect with your friends via real-time texts, voice/video calls, status moments, and sandbox eCommerce.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 3. Mobile Bottom Navigation Bar (Visible only on mobile, when no chat is active) */}
        {!activeChat && (
          <div className="md:hidden h-16 bg-white dark:bg-[#161722] border-t border-slate-200 dark:border-slate-800 flex items-center justify-around z-10 shrink-0">
            <button
              onClick={() => setActiveTab('chats')}
              className={`flex flex-col items-center gap-1 ${activeTab === 'chats' ? 'text-indigo-500' : 'text-slate-400'}`}
            >
              <MessageSquare className="h-5 w-5" />
              <span className="text-[10px]">Chats</span>
            </button>
            <button
              onClick={() => setActiveTab('calls')}
              className={`flex flex-col items-center gap-1 ${activeTab === 'calls' ? 'text-indigo-500' : 'text-slate-400'}`}
            >
              <Phone className="h-5 w-5" />
              <span className="text-[10px]">Calls</span>
            </button>
            <button
              onClick={() => setActiveTab('communities')}
              className={`flex flex-col items-center gap-1 ${activeTab === 'communities' ? 'text-indigo-500' : 'text-slate-400'}`}
            >
              <Users className="h-5 w-5" />
              <span className="text-[10px]">Groups</span>
            </button>
            <button
              onClick={() => setActiveTab('moments')}
              className={`flex flex-col items-center gap-1 ${activeTab === 'moments' ? 'text-indigo-500' : 'text-slate-400'}`}
            >
              <Compass className="h-5 w-5" />
              <span className="text-[10px]">Discover</span>
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              className={`flex flex-col items-center gap-1 ${activeTab === 'settings' ? 'text-indigo-500' : 'text-slate-400'}`}
            >
              <User className="h-5 w-5" />
              <span className="text-[10px]">Profile</span>
            </button>
          </div>
        )}
      </div>

      {/* 4. Calling Overlay */}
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
