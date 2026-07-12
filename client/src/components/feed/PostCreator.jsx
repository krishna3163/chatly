import React, { useState, useRef } from 'react';
import { Image, Video, Code, BarChart2, Calendar, Smile, ShieldAlert, Sparkles, X, Plus } from 'lucide-react';
import { api } from '../../context/AuthContext';

const EMOJIS = ['😀', '😂', '😍', '🔥', '🚀', '👏', '🎉', '💯', '🤔', '👍', '❤️'];

const MOCK_GIFS = [
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM3BndWoxZXc4bHl1cThpYXZkcWptc2ptOXh5eGV4dG5ndHpncmJ4cyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/t3s3tTXXj55EQ/giphy.gif',
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExaXZndXZtNG10aGJzZm0waTR0b3BsdDdsamVhbHBpdnVpa3p1bXRkMCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/cuPm42CA2cLy8/giphy.gif',
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExdW1pNG91bmF0Y2g5cjU4MnA0cjVwdm9iZ3NreDQ1aDlxOWxlNzRpNyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/13CoXDiaCcC2EA/giphy.gif'
];

const PostCreator = ({ onPostCreated }) => {
  const [content, setContent] = useState('');
  const [postType, setPostType] = useState('text'); // 'text' | 'image' | 'video' | 'poll' | 'code'
  const [loading, setLoading] = useState(false);
  const [mediaList, setMediaList] = useState([]); // [{ url, type }]
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  
  // Custom type configurations
  const [codeLanguage, setCodeLanguage] = useState('javascript');
  const [code, setCode] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [isNSFW, setIsNSFW] = useState(false);
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [commentsDisabled, setCommentsDisabled] = useState(false);

  const fileInputRef = useRef(null);

  const handleMediaUpload = (e) => {
    const files = Array.from(e.target.files);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        setMediaList((prev) => [...prev, { url: reader.result, type: file.type.startsWith('video') ? 'video' : 'image' }]);
        setPostType(file.type.startsWith('video') ? 'video' : 'image');
      };
      reader.readAsDataURL(file);
    });
  };

  const handleAddEmoji = (emoji) => {
    setContent((prev) => prev + emoji);
    setShowEmojiPicker(false);
  };

  const handleSelectGif = (gifUrl) => {
    setMediaList([{ url: gifUrl, type: 'image' }]);
    setPostType('gif');
    setShowGifPicker(false);
  };

  const handleAddPollOption = () => {
    if (pollOptions.length < 5) {
      setPollOptions([...pollOptions, '']);
    }
  };

  const handlePollOptionChange = (index, value) => {
    const updated = [...pollOptions];
    updated[index] = value;
    setPollOptions(updated);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() && mediaList.length === 0 && !code && !pollQuestion) return;

    setLoading(true);
    try {
      const payload = {
        type: postType,
        content: content,
        media: mediaList,
        isNSFW,
        isSpoiler,
        commentsDisabled,
      };

      if (postType === 'code') {
        payload.codeSnippet = { language: codeLanguage, code };
      } else if (postType === 'poll') {
        payload.poll = {
          question: pollQuestion,
          options: pollOptions.filter(opt => opt.trim() !== '')
        };
      }

      const response = await api.post('/api/posts', payload);
      
      // Reset form
      setContent('');
      setMediaList([]);
      setPostType('text');
      setCode('');
      setPollQuestion('');
      setPollOptions(['', '']);
      setIsNSFW(false);
      setIsSpoiler(false);
      setCommentsDisabled(false);
      
      if (onPostCreated) onPostCreated(response.data);
    } catch (error) {
      console.error('Error creating post:', error);
      alert('Error creating post');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Main Textarea */}
        <textarea
          rows="3"
          placeholder="What's happening? Support #hashtags, @mentions..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full text-sm bg-slate-50 dark:bg-slate-850 border border-transparent focus:border-emerald-500/25 rounded-2xl p-4 focus:outline-none focus:bg-white dark:focus:bg-slate-900 transition-all resize-none"
        />

        {/* Media Preview Carousels */}
        {mediaList.length > 0 && (
          <div className="flex gap-2 overflow-x-auto py-2">
            {mediaList.map((item, index) => (
              <div key={index} className="relative h-20 w-32 rounded-xl overflow-hidden border border-slate-100 dark:border-slate-800 shrink-0">
                {item.type === 'video' ? (
                  <video src={item.url} className="h-full w-full object-cover" />
                ) : (
                  <img src={item.url} alt="Uploaded Media" className="h-full w-full object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => setMediaList(mediaList.filter((_, i) => i !== index))}
                  className="absolute top-1 right-1 p-1 bg-black/60 hover:bg-black/80 rounded-full text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Code Snippet input form */}
        {postType === 'code' && (
          <div className="bg-slate-50 dark:bg-slate-850 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-slate-400">Embed Code Snippet</span>
              <select
                value={codeLanguage}
                onChange={(e) => setCodeLanguage(e.target.value)}
                className="text-xs bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-lg p-1"
              >
                <option value="javascript">JavaScript</option>
                <option value="html">HTML</option>
                <option value="css">CSS</option>
                <option value="python">Python</option>
                <option value="markdown">Markdown</option>
              </select>
            </div>
            <textarea
              rows="4"
              placeholder="Paste your code snippet here..."
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full text-xs font-mono bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-3 focus:outline-none focus:border-emerald-500"
            />
          </div>
        )}

        {/* Interactive Poll Form */}
        {postType === 'poll' && (
          <div className="bg-slate-50 dark:bg-slate-850 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3">
            <input
              type="text"
              placeholder="Ask a question..."
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-3 focus:outline-none focus:border-emerald-500"
            />
            <div className="space-y-2">
              {pollOptions.map((opt, index) => (
                <input
                  key={index}
                  type="text"
                  placeholder={`Option ${index + 1}`}
                  value={opt}
                  onChange={(e) => handlePollOptionChange(index, e.target.value)}
                  className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-2.5 focus:outline-none focus:border-emerald-500"
                />
              ))}
            </div>
            {pollOptions.length < 5 && (
              <button
                type="button"
                onClick={handleAddPollOption}
                className="flex items-center gap-1 text-[10px] text-emerald-500 font-semibold hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add Option
              </button>
            )}
          </div>
        )}

        {/* Audience / Safety Preferences */}
        <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-50 dark:border-slate-800/80 pt-3">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isNSFW}
              onChange={(e) => setIsNSFW(e.target.checked)}
              className="accent-emerald-500"
            />
            <span>NSFW</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isSpoiler}
              onChange={(e) => setIsSpoiler(e.target.checked)}
              className="accent-emerald-500"
            />
            <span>Spoiler</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={commentsDisabled}
              onChange={(e) => setCommentsDisabled(e.target.checked)}
              className="accent-emerald-500"
            />
            <span>Disable Comments</span>
          </label>
        </div>

        {/* Action Triggers */}
        <div className="flex justify-between items-center border-t border-slate-50 dark:border-slate-800/80 pt-3">
          <div className="flex items-center gap-3 text-slate-400">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors hover:text-emerald-500"
              title="Add Image/Video"
            >
              <Image className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => { setPostType(postType === 'code' ? 'text' : 'code'); setCode(''); }}
              className={`p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors ${postType === 'code' ? 'text-emerald-500 bg-emerald-500/5' : 'hover:text-emerald-500'}`}
              title="Add Code Snippet"
            >
              <Code className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => { setPostType(postType === 'poll' ? 'text' : 'poll'); setPollQuestion(''); setPollOptions(['', '']); }}
              className={`p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors ${postType === 'poll' ? 'text-emerald-500 bg-emerald-500/5' : 'hover:text-emerald-500'}`}
              title="Create Poll"
            >
              <BarChart2 className="h-4.5 w-4.5" />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors hover:text-emerald-500"
                title="Add Emoji"
              >
                <Smile className="h-4.5 w-4.5" />
              </button>
              {showEmojiPicker && (
                <div className="absolute bottom-10 left-0 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-2 shadow-lg flex gap-1.5 z-40">
                  {EMOJIS.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleAddEmoji(emoji)}
                      className="text-lg hover:scale-125 transition-transform"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowGifPicker(!showGifPicker)}
                className="px-2 py-1 text-[10px] font-extrabold border-2 border-slate-200 dark:border-slate-800 rounded-lg hover:border-emerald-500 hover:text-emerald-500 transition-colors"
                title="Search GIF"
              >
                GIF
              </button>
              {showGifPicker && (
                <div className="absolute bottom-10 left-0 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-2 shadow-lg flex gap-2 z-40 w-48 overflow-x-auto">
                  {MOCK_GIFS.map((gif, index) => (
                    <img
                      key={index}
                      src={gif}
                      alt="GIF Preview"
                      onClick={() => handleSelectGif(gif)}
                      className="h-14 w-20 object-cover rounded-lg cursor-pointer hover:opacity-85"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-1.5 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-2xl text-xs transition-all shadow-md shadow-emerald-500/10 disabled:opacity-50"
          >
            {loading ? 'Posting...' : (
              <>
                <Sparkles className="h-3.5 w-3.5" /> Publish
              </>
            )}
          </button>
        </div>

        {/* Hidden inputs */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleMediaUpload}
          multiple
          accept="image/*,video/*"
          className="hidden"
        />
      </form>
    </div>
  );
};

export default PostCreator;
