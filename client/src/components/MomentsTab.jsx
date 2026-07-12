import React, { useState, useEffect, useRef } from 'react';
import { api, useAuth } from '../context/AuthContext';
import { Heart, MessageCircle, Send, Plus, X, User, Image, Camera, ChevronLeft, ChevronRight, AlertTriangle, ShieldAlert, Sparkles } from 'lucide-react';
import PostCreator from './feed/PostCreator';

const MomentsTab = () => {
  const [moments, setMoments] = useState([]);
  const [feed, setFeed] = useState([]); // Grouped by user for story style
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [momentContent, setMomentContent] = useState('');
  const [momentType, setMomentType] = useState('text'); // 'text' | 'image'
  const [imagePreview, setImagePreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedLoading, setFeedLoading] = useState(true);

  // Story Viewer Overlay State
  const [activeStoryGroup, setActiveStoryGroup] = useState(null); // The user's group of stories
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [newCommentText, setNewCommentText] = useState('');
  const [feedComments, setFeedComments] = useState({}); // momentId -> commentText
  const [storyProgress, setStoryProgress] = useState(0);

  // Hybrid Social Feed Module States
  const [posts, setPosts] = useState([]);
  const [activeFeedType, setActiveFeedType] = useState('home');
  const [postsLoading, setPostsLoading] = useState(true);

  const { user } = useAuth();
  const fileInputRef = useRef(null);


  const fetchFeed = async () => {
    try {
      const response = await api.get('/api/moments/feed');
      setMoments(response.data);
      groupMomentsByUser(response.data);
    } catch (error) {
      console.error('Error fetching feed:', error);
    } finally {
      setFeedLoading(false);
    }
  };

  const fetchPosts = async (feedType = activeFeedType) => {
    try {
      setPostsLoading(true);
      const response = await api.get(`/api/posts/feed/${feedType}`);
      setPosts(response.data);
    } catch (error) {
      console.error('Error fetching posts:', error);
    } finally {
      setPostsLoading(false);
    }
  };

  const handleLikePost = async (postId) => {
    try {
      const response = await api.post(`/api/posts/${postId}/like`);
      setPosts(posts.map((p) => (p._id === postId ? response.data : p)));
    } catch (error) {
      console.error('Error liking post:', error);
    }
  };

  const handleDeletePost = async (postId) => {
    if (!window.confirm('Are you sure you want to delete this post?')) return;
    try {
      await api.delete(`/api/posts/${postId}`);
      setPosts(posts.filter((p) => p._id !== postId));
    } catch (error) {
      console.error('Error deleting post:', error);
    }
  };

  const handleVotePoll = async (postId, optionId) => {
    try {
      const response = await api.post(`/api/posts/${postId}/poll/vote`, { optionId });
      setPosts(posts.map((p) => (p._id === postId ? response.data : p)));
    } catch (error) {
      console.error('Error voting on poll:', error);
    }
  };

  useEffect(() => {
    fetchFeed();
    fetchPosts();
  }, []);

  // Group moments by user so we can render them as sequentially tap-through stories
  const groupMomentsByUser = (momentsList) => {
    const groups = {};
    momentsList.forEach((moment) => {
      const userId = moment.user._id;
      if (!groups[userId]) {
        groups[userId] = {
          user: moment.user,
          stories: [],
        };
      }
      groups[userId].stories.push(moment);
    });

    // Convert object to array, put current user first if they have moments
    const sortedGroups = Object.values(groups).sort((a, b) => {
      if (a.user._id === user._id) return -1;
      if (b.user._id === user._id) return 1;
      return 0;
    });

    setFeed(sortedGroups);
  };

  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
        setMomentType('image');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCreateMoment = async (e) => {
    e.preventDefault();
    if (!momentContent.trim() && !imagePreview) return;

    setLoading(true);
    try {
      const payload = {
        content: momentType === 'image' ? imagePreview : momentContent,
        type: momentType,
      };
      // For images, we can add the text as a comment initially or support content description
      // But let's just upload content
      await api.post('/api/moments', payload);
      setMomentContent('');
      setImagePreview('');
      setMomentType('text');
      setIsCreateOpen(false);
      fetchFeed();
    } catch (err) {
      console.error(err);
      alert('Error creating moment');
    } finally {
      setLoading(false);
    }
  };

  // Story Viewer Auto-Advance Progress
  useEffect(() => {
    if (!activeStoryGroup) return;

    setStoryProgress(0);
    const interval = setInterval(() => {
      setStoryProgress((prev) => {
        if (prev >= 100) {
          // Advance to next story
          handleNextStory();
          return 0;
        }
        return prev + 1.5;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [activeStoryGroup, activeStoryIndex]);

  const handleNextStory = () => {
    if (!activeStoryGroup) return;
    const stories = activeStoryGroup.stories;
    if (activeStoryIndex < stories.length - 1) {
      setActiveStoryIndex(activeStoryIndex + 1);
    } else {
      // Find next user group in feed
      const groupIdx = feed.findIndex((g) => g.user._id === activeStoryGroup.user._id);
      if (groupIdx > -1 && groupIdx < feed.length - 1) {
        setActiveStoryGroup(feed[groupIdx + 1]);
        setActiveStoryIndex(0);
      } else {
        // No more stories
        setActiveStoryGroup(null);
      }
    }
  };

  const handlePrevStory = () => {
    if (!activeStoryGroup) return;
    if (activeStoryIndex > 0) {
      setActiveStoryIndex(activeStoryIndex - 1);
    } else {
      // Find previous user group
      const groupIdx = feed.findIndex((g) => g.user._id === activeStoryGroup.user._id);
      if (groupIdx > 0) {
        const prevGroup = feed[groupIdx - 1];
        setActiveStoryGroup(prevGroup);
        setActiveStoryIndex(prevGroup.stories.length - 1);
      } else {
        // First user first story, do nothing or reset
        setStoryProgress(0);
      }
    }
  };

  const handleLikeStory = async (momentId) => {
    try {
      const response = await api.post(`/api/moments/${momentId}/like`);
      
      // Update local state feed
      const updatedMoments = moments.map((m) => (m._id === momentId ? response.data : m));
      setMoments(updatedMoments);
      groupMomentsByUser(updatedMoments);

      // Keep active story group sync
      if (activeStoryGroup) {
        const updatedStories = activeStoryGroup.stories.map((s) => (s._id === momentId ? response.data : s));
        setActiveStoryGroup({
          ...activeStoryGroup,
          stories: updatedStories,
        });
      }
    } catch (error) {
      console.error(error);
    }
  };

  const handleAddComment = async (e, momentId, isFeed = false) => {
    e.preventDefault();
    const commentText = isFeed ? (feedComments[momentId] || '') : newCommentText;
    if (!commentText.trim()) return;

    try {
      const response = await api.post(`/api/moments/${momentId}/comment`, { text: commentText });
      if (isFeed) {
        setFeedComments({
          ...feedComments,
          [momentId]: '',
        });
      } else {
        setNewCommentText('');
      }
      
      // Update states
      const updatedMoments = moments.map((m) => (m._id === momentId ? response.data : m));
      setMoments(updatedMoments);
      groupMomentsByUser(updatedMoments);

      if (activeStoryGroup) {
        const updatedStories = activeStoryGroup.stories.map((s) => (s._id === momentId ? response.data : s));
        setActiveStoryGroup({
          ...activeStoryGroup,
          stories: updatedStories,
        });
      }
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800">
        <h2 className="text-xl font-bold">Moments</h2>
        <button
          onClick={() => setIsCreateOpen(true)}
          className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-xs transition-colors"
        >
          <Plus className="h-4 w-4" />
          Add Moment
        </button>
      </div>

      {/* Stories Horizontal Tray */}
      <div className="p-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex gap-4 overflow-x-auto select-none shrink-0">
        {feedLoading ? (
          <div className="flex gap-4 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col items-center gap-1.5">
                <div className="h-14 w-14 rounded-full bg-slate-200 dark:bg-slate-800"></div>
                <div className="h-2.5 w-10 bg-slate-200 dark:bg-slate-800 rounded"></div>
              </div>
            ))}
          </div>
        ) : feed.length === 0 ? (
          <div className="flex items-center gap-3 text-xs text-slate-400 py-2">
            <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
            <p>No active moments. Post one to share with your contacts!</p>
          </div>
        ) : (
          feed.map((group) => {
            const hasStories = group.stories.length > 0;
            const isMe = group.user._id === user._id;

            return (
              <div
                key={group.user._id}
                onClick={() => {
                  setActiveStoryGroup(group);
                  setActiveStoryIndex(0);
                }}
                className="flex flex-col items-center gap-1 cursor-pointer shrink-0"
              >
                <div className="relative">
                  <div className="h-15 w-15 rounded-full overflow-hidden p-0.5 border-2 border-emerald-500 bg-slate-100 dark:bg-slate-800">
                    <div className="h-full w-full rounded-full overflow-hidden">
                      {group.user.avatar ? (
                        <img src={group.user.avatar} alt="Avatar" className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center bg-slate-200 dark:bg-slate-700">
                          <User className="h-6 w-6 text-slate-400" />
                        </div>
                      )}
                    </div>
                  </div>
                  {isMe && (
                    <span className="absolute bottom-0 right-0 h-4.5 w-4.5 bg-emerald-500 text-white rounded-full flex items-center justify-center border border-white dark:border-slate-900 text-[10px] font-bold">
                      +
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium max-w-[65px] truncate">
                  {isMe ? 'My Story' : group.user.name}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Timeline Feed style below the horizontal tray */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        
        {/* Feed Tab Selector (Home/Following/Trending/Explore) */}
        <div className="flex justify-between items-center">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">Feed Updates</h3>
          <div className="flex gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl">
            {['home', 'following', 'trending', 'explore'].map((type) => (
              <button
                key={type}
                onClick={() => {
                  setActiveFeedType(type);
                  fetchPosts(type);
                }}
                className={`px-3 py-1.5 rounded-xl text-[10px] font-bold capitalize transition-all ${
                  activeFeedType === type
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        {/* Post Creator Box */}
        <PostCreator onPostCreated={() => fetchPosts()} />

        {/* Posts Feed List */}
        {postsLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="p-5 bg-white dark:bg-slate-900 rounded-3xl animate-pulse space-y-4">
                <div className="flex gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-slate-800"></div>
                  <div className="h-3.5 w-1/3 bg-slate-200 dark:bg-slate-800 rounded mt-2.5"></div>
                </div>
                <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center py-16 text-slate-405 dark:text-slate-500">
            <Sparkles className="h-12 w-12 stroke-1 mx-auto mb-2 text-slate-300" />
            <p className="text-sm font-medium">No posts here yet. Be the first to share something!</p>
          </div>
        ) : (
          posts.map((post) => {
            const isLiked = post.likes.includes(user._id);

            return (
              <div
                key={post._id}
                className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-3xl p-5 shadow-sm space-y-4"
              >
                {/* Header (Author, Badge, Delete) */}
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center border border-slate-150 dark:border-slate-700">
                      {post.user.avatar ? (
                        <img src={post.user.avatar} alt="Avatar" className="h-full w-full object-cover" />
                      ) : (
                        <User className="h-5 w-5 text-slate-405 dark:text-slate-500" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-bold text-sm text-slate-800 dark:text-white">{post.user.name}</h4>
                        {post.user.isVerified && (
                          <span
                            className="inline-flex h-4 w-4 bg-blue-500 text-white rounded-full text-[9px] items-center justify-center font-bold"
                            title="Verified Creator"
                          >
                            ✓
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {new Date(post.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} at{' '}
                        {new Date(post.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>

                  {post.user._id === user._id && (
                    <button
                      onClick={() => handleDeletePost(post._id)}
                      className="text-slate-400 hover:text-red-500 p-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Content Area */}
                <div className="space-y-3">
                  {/* Action Badges */}
                  <div className="flex flex-wrap gap-1.5">
                    {post.isNSFW && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-bold bg-red-100 text-red-650 dark:bg-red-950/40 dark:text-red-400 border border-red-200/30">
                        <ShieldAlert className="h-3 w-3" /> NSFW
                      </span>
                    )}
                    {post.isSpoiler && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-650 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200/30">
                        SPOILER
                      </span>
                    )}
                  </div>

                  <p className={`text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap ${post.isSpoiler ? 'blur-sm hover:blur-none select-none hover:select-text cursor-pointer transition-all' : ''}`}>
                    {post.content}
                  </p>

                  {/* Render Images / Video Carousel */}
                  {post.media && post.media.length > 0 && (
                    <div className="grid gap-2 grid-cols-1 rounded-2xl overflow-hidden border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                      {post.media.map((item, idx) => (
                        <div key={idx} className="relative max-h-96 flex justify-center">
                          {item.type === 'video' ? (
                            <video src={item.url} controls className="max-h-96 object-contain w-full" />
                          ) : (
                            <img src={item.url} alt="Post Content" className="max-h-96 object-contain" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Render Code Block */}
                  {post.codeSnippet && post.codeSnippet.code && (
                    <div className="bg-slate-900 text-slate-100 p-4 rounded-2xl font-mono text-xs overflow-x-auto border border-slate-800">
                      <div className="flex justify-between items-center text-[9px] text-slate-500 border-b border-slate-850 pb-2 mb-2 select-none">
                        <span>CODE SNIPPET ({post.codeSnippet.language.toUpperCase()})</span>
                      </div>
                      <pre><code>{post.codeSnippet.code}</code></pre>
                    </div>
                  )}

                  {/* Render Interactive Poll */}
                  {post.poll && post.poll.options && (
                    <div className="bg-slate-50 dark:bg-slate-850 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-2">
                      <h5 className="text-xs font-bold text-slate-700 dark:text-slate-200">{post.poll.question}</h5>
                      <div className="space-y-2">
                        {post.poll.options.map((opt) => {
                          const totalVotes = post.poll.options.reduce((acc, o) => acc + o.votes.length, 0);
                          const percent = totalVotes > 0 ? Math.round((opt.votes.length / totalVotes) * 100) : 0;
                          const hasVoted = opt.votes.includes(user._id);

                          return (
                            <button
                              key={opt._id}
                              onClick={() => handleVotePoll(post._id, opt._id)}
                              disabled={post.poll.options.some(o => o.votes.includes(user._id))}
                              className="relative w-full overflow-hidden text-left p-3 rounded-xl border border-slate-150 dark:border-slate-800 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors flex justify-between items-center"
                            >
                              <div className="absolute left-0 top-0 bottom-0 bg-emerald-500/10 transition-all duration-500" style={{ width: `${percent}%` }} />
                              <span className="relative z-10">{opt.text} {hasVoted && '✓'}</span>
                              <span className="relative z-10 text-slate-400">{percent}% ({opt.votes.length})</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Controls (Like, Comment counts) */}
                <div className="flex items-center gap-4 pt-2 border-t border-slate-50 dark:border-slate-800/80 text-slate-500 text-xs">
                  <button
                    onClick={() => handleLikePost(post._id)}
                    className={`flex items-center gap-1 hover:text-red-500 transition-colors ${
                      isLiked ? 'text-red-500 font-bold' : ''
                    }`}
                  >
                    <Heart className={`h-4.5 w-4.5 ${isLiked ? 'fill-red-500' : ''}`} />
                    <span>{post.likes.length}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <MessageCircle className="h-4.5 w-4.5" />
                    <span>{post.commentCount} Comments</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* CREATE MOMENT MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-xl border border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-bold">New Moment Status</h3>
              <button
                onClick={() => {
                  setIsCreateOpen(false);
                  setImagePreview('');
                  setMomentContent('');
                  setMomentType('text');
                }}
                className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateMoment} className="mt-4 space-y-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMomentType('text')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    momentType === 'text'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-350'
                  }`}
                >
                  Text Status
                </button>
                <button
                  type="button"
                  onClick={() => setMomentType('image')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    momentType === 'image'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-350'
                  }`}
                >
                  Image Status
                </button>
              </div>

              {momentType === 'text' ? (
                <textarea
                  rows="4"
                  placeholder="Share what is on your mind..."
                  required
                  value={momentContent}
                  onChange={(e) => setMomentContent(e.target.value)}
                  className="block w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-center w-full">
                    {imagePreview ? (
                      <div className="relative w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-48 flex justify-center">
                        <img src={imagePreview} alt="Selected Preview" className="object-contain" />
                        <button
                          type="button"
                          onClick={() => setImagePreview('')}
                          className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-900/60 text-white hover:bg-slate-900/80"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850/50">
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <Image className="h-8 w-8 text-slate-400 mb-2" />
                          <p className="text-xs text-slate-500">Upload status photo</p>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleImageSelect}
                        />
                      </label>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || (momentType === 'text' ? !momentContent.trim() : !imagePreview)}
                className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-white hover:bg-emerald-600 focus:outline-none disabled:bg-emerald-500/50"
              >
                {loading ? 'Posting...' : 'Publish Status'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* FULL SCREEN STORY VIEWER OVERLAY */}
      {activeStoryGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          <div className="w-full max-w-lg h-[90vh] flex flex-col justify-between text-white relative">
            
            {/* Top Close Button & Progress bars */}
            <div className="absolute top-4 inset-x-0 px-4 space-y-3 z-35">
              {/* Progress bars segment */}
              <div className="flex gap-1">
                {activeStoryGroup.stories.map((story, index) => {
                  let width = '0%';
                  if (index < activeStoryIndex) width = '100%';
                  else if (index === activeStoryIndex) width = `${storyProgress}%`;

                  return (
                    <div key={story._id} className="h-1 flex-1 bg-white/30 rounded-full overflow-hidden">
                      <div className="h-full bg-white transition-all duration-100 ease-linear" style={{ width }} />
                    </div>
                  );
                })}
              </div>

              {/* Story User details & Close icon */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-full overflow-hidden border border-white/20">
                    {activeStoryGroup.user.avatar ? (
                      <img src={activeStoryGroup.user.avatar} alt="Avatar" className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center bg-slate-700">
                        <User className="h-4 w-4 text-white" />
                      </div>
                    )}
                  </div>
                  <span className="font-semibold text-sm">{activeStoryGroup.user.name}</span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(activeStoryGroup.stories[activeStoryIndex].createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <button
                  onClick={() => setActiveStoryGroup(null)}
                  className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Left/Right click triggers */}
            <div className="absolute inset-y-16 inset-x-0 flex justify-between z-20 pointer-events-none">
              <button onClick={handlePrevStory} className="h-full w-1/4 cursor-pointer pointer-events-auto" />
              <button onClick={handleNextStory} className="h-full w-1/4 cursor-pointer pointer-events-auto" />
            </div>

            {/* Story Content View */}
            <div className="flex-1 flex items-center justify-center p-4">
              {activeStoryGroup.stories[activeStoryIndex].type === 'image' ? (
                <img
                  src={activeStoryGroup.stories[activeStoryIndex].content}
                  alt="Story Content"
                  className="max-h-[60vh] max-w-full object-contain"
                />
              ) : (
                <div className="p-8 text-center text-xl md:text-2xl font-medium max-w-md break-words font-serif leading-relaxed">
                  {activeStoryGroup.stories[activeStoryIndex].content}
                </div>
              )}
            </div>

            {/* Bottom Story interactions (Likes & comments list) */}
            <div className="px-4 pb-4 space-y-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent pt-8 z-30">
              
              {/* Like trigger */}
              <div className="flex items-center justify-between text-xs">
                <button
                  onClick={() => handleLikeStory(activeStoryGroup.stories[activeStoryIndex]._id)}
                  className="flex items-center gap-1 text-white hover:text-red-500"
                >
                  <Heart
                    className={`h-5 w-5 ${
                      activeStoryGroup.stories[activeStoryIndex].likes.includes(user._id)
                        ? 'fill-red-500 text-red-500'
                        : ''
                    }`}
                  />
                  <span>{activeStoryGroup.stories[activeStoryIndex].likes.length} Likes</span>
                </button>

                <span>{activeStoryGroup.stories[activeStoryIndex].comments.length} Comments</span>
              </div>

              {/* Story Comments scrolling list */}
              {activeStoryGroup.stories[activeStoryIndex].comments.length > 0 && (
                <div className="max-h-24 overflow-y-auto space-y-1.5 text-xs bg-white/5 p-2 rounded-xl border border-white/10">
                  {activeStoryGroup.stories[activeStoryIndex].comments.map((comment) => (
                    <div key={comment._id} className="flex gap-1.5">
                      <span className="font-semibold text-slate-350">{comment.user.name}:</span>
                      <span>{comment.text}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Post comment input */}
              <form
                onSubmit={(e) => handleAddComment(e, activeStoryGroup.stories[activeStoryIndex]._id)}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  placeholder="Reply to story..."
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  className="flex-1 rounded-xl border border-white/20 bg-white/10 py-2 px-4 text-xs text-white placeholder-white/40 focus:outline-none focus:bg-white/15"
                />
                <button
                  type="submit"
                  disabled={!newCommentText.trim()}
                  className="p-2.5 bg-emerald-500 text-white rounded-xl hover:bg-emerald-600 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MomentsTab;
