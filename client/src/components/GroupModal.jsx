import React, { useState } from 'react';
import { api } from '../context/AuthContext';
import { X, Search, User } from 'lucide-react';

const GroupModal = ({ isOpen, onClose, contacts, onGroupCreated }) => {
  const [groupName, setGroupName] = useState('');
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [avatar, setAvatar] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSelectUser = (user) => {
    if (selectedUsers.some((u) => u._id === user._id)) {
      setSelectedUsers(selectedUsers.filter((u) => u._id !== user._id));
    } else {
      setSelectedUsers([...selectedUsers, user]);
    }
  };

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!groupName.trim()) {
      return setError('Group name is required');
    }
    if (selectedUsers.length < 2) {
      return setError('Please select at least 2 contacts');
    }

    setLoading(true);
    setError('');

    try {
      const userIds = selectedUsers.map((u) => u._id);
      const response = await api.post('/api/chats/group', {
        name: groupName,
        users: JSON.stringify(userIds),
        avatar,
      });
      onGroupCreated(response.data);
      onClose();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || 'Error creating group');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-xl font-bold">Create Group Chat</h3>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm dark:bg-red-955/30 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Group Avatar
            </label>
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                {avatar ? (
                  <img src={avatar} alt="Group Avatar" className="h-full w-full object-cover" />
                ) : (
                  <User className="h-6 w-6 text-slate-400" />
                )}
              </div>
              <input type="file" accept="image/*" onChange={handleImageChange} className="text-xs" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Group Name
            </label>
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Work Buds, Family"
              className="block w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-3 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Select Contacts (minimum 2)
            </label>
            <div className="max-h-48 overflow-y-auto border border-slate-100 dark:border-slate-800 rounded-xl p-2 space-y-1">
              {contacts.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-4">No contacts available to add.</p>
              ) : (
                contacts.map((contact) => (
                  <div
                    key={contact._id}
                    onClick={() => handleSelectUser(contact)}
                    className={`flex items-center gap-3 p-2 rounded-xl cursor-pointer transition-colors ${
                      selectedUsers.some((u) => u._id === contact._id)
                        ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="h-8 w-8 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700">
                      {contact.avatar ? (
                        <img src={contact.avatar} alt={contact.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-slate-400">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                    <span className="text-sm font-medium">{contact.name}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-white hover:bg-emerald-600 focus:outline-none disabled:bg-emerald-500/50"
          >
            {loading ? 'Creating...' : 'Create Group'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default GroupModal;
