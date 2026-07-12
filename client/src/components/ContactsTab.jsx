import React, { useState, useEffect } from 'react';
import { api } from '../context/AuthContext';
import { Search, UserPlus, MessageSquare, User, Check, AlertCircle } from 'lucide-react';

const ContactsTab = ({ onStartChat }) => {
  const [contacts, setContacts] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchingGCP, setIsSearchingGCP] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const fetchContacts = async () => {
    try {
      const response = await api.get('/api/users/contacts');
      setContacts(response.data);
    } catch (error) {
      console.error('Error fetching contacts:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContacts();
  }, []);

  const handleSearch = async (e) => {
    const val = e.target.value;
    setSearchQuery(val);

    if (!val.trim()) {
      setSearchResults([]);
      setIsSearchingGCP(false);
      return;
    }

    setIsSearchingGCP(true);
    try {
      const response = await api.get(`/api/users/search?q=${val}`);
      setSearchResults(response.data);
    } catch (error) {
      console.error('Error searching users:', error);
    }
  };

  const handleAddContact = async (contactId) => {
    try {
      await api.post('/api/users/contacts', { contactId });
      setMessage('Contact added successfully!');
      setTimeout(() => setMessage(''), 3000);
      fetchContacts();
      // Remove from search results or update state
      setSearchResults(searchResults.filter((u) => u._id !== contactId));
    } catch (error) {
      console.error('Error adding contact:', error);
      alert(error.response?.data?.message || 'Failed to add contact');
    }
  };

  const handleStartChatFlow = async (userId) => {
    try {
      const response = await api.post('/api/chats', { userId });
      onStartChat(response.data);
    } catch (error) {
      console.error('Error starting chat:', error);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900">
      {/* Title */}
      <div className="px-4 py-4 border-b border-slate-100 dark:border-slate-800">
        <h2 className="text-xl font-bold">Contacts</h2>
      </div>

      {/* Message alert */}
      {message && (
        <div className="mx-3 mt-3 p-2 text-center text-xs font-semibold rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400">
          {message}
        </div>
      )}

      {/* Global User Search */}
      <div className="p-3">
        <div className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
            <Search className="h-4 w-4" />
          </div>
          <input
            type="text"
            placeholder="Search email or name to add contacts..."
            value={searchQuery}
            onChange={handleSearch}
            className="block w-full rounded-xl border border-slate-100 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-850 dark:text-white dark:focus:bg-slate-900"
          />
        </div>
      </div>

      {/* Search results or contact list */}
      <div className="flex-1 overflow-y-auto px-2 space-y-1">
        {isSearchingGCP ? (
          <div>
            <h3 className="px-2 py-1 text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Search Results</h3>
            {searchResults.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-6">No users found</p>
            ) : (
              searchResults.map((user) => {
                const isAlreadyContact = contacts.some((c) => c._id === user._id);
                return (
                  <div
                    key={user._id}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center border border-slate-100 dark:border-slate-700">
                        {user.avatar ? (
                          <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
                        ) : (
                          <User className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                      <div>
                        <h4 className="font-semibold text-sm">{user.name}</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[150px]">{user.email}</p>
                      </div>
                    </div>
                    {isAlreadyContact ? (
                      <button
                        onClick={() => handleStartChatFlow(user._id)}
                        className="p-2 text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 rounded-xl transition-colors"
                        title="Chat"
                      >
                        <MessageSquare className="h-4.5 w-4.5" />
                      </button>
                    ) : (
                      <button
                        onClick={() => handleAddContact(user._id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-medium text-xs transition-colors"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Add
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div>
            <h3 className="px-2 py-1 text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">My Contacts</h3>
            {loading ? (
              <div className="space-y-3 p-4 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800"></div>
                    <div className="h-3 w-1/2 bg-slate-200 dark:bg-slate-800 rounded"></div>
                  </div>
                ))}
              </div>
            ) : contacts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                <User className="h-10 w-10 stroke-1 mb-2" />
                <p className="text-sm">No contacts added yet</p>
                <p className="text-xs mt-1 text-center px-4">Search for users by email above to add them as mutual contacts.</p>
              </div>
            ) : (
              contacts.map((contact) => (
                <div
                  key={contact._id}
                  onClick={() => handleStartChatFlow(contact._id)}
                  className="flex items-center gap-3 p-3 rounded-xl cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all border border-transparent hover:border-slate-100 dark:hover:border-slate-800"
                >
                  <div className="h-9 w-9 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-850 flex items-center justify-center border border-slate-100 dark:border-slate-700">
                    {contact.avatar ? (
                      <img src={contact.avatar} alt={contact.name} className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-4.5 w-4.5 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-sm truncate">{contact.name}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{contact.bio || contact.statusText}</p>
                  </div>
                  <div className="p-1.5 text-slate-400 group-hover:text-emerald-500 rounded-lg">
                    <MessageSquare className="h-4 w-4" />
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ContactsTab;
