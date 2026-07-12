# WeChat-Lite — Build Blueprint

A real-time chat + voice/video call + social feed + mock-wallet app, built in phases.
Feed **one phase at a time** to your AI coding tool (Claude Code, Cursor, etc.), test it, then move to the next. This is *why* it will actually work — one giant prompt trying to build everything at once is how you get a pile of half-wired buttons.

> ⚠️ Don't name/brand it "WeChat" if you plan to show it publicly — WeChat is a trademark. Pick your own name/logo; borrow only the UX ideas. Suggested working name below: **"Chatly"** (swap for your own).

---

## 0. Tech Stack (all free-tier friendly)

```
Frontend:   React (Vite) + TailwindCSS + Framer Motion + React Router
Backend:    Node.js + Express + Socket.io (real-time + WebRTC signaling)
Database:   MongoDB Atlas (free M0 cluster)
Auth:       JWT (access + refresh tokens) + bcrypt password hashing
Calling:    WebRTC + Google STUN + a free TURN relay (Open Relay / Metered)
Media:      Cloudinary free tier (images, stories)
Payments:   Razorpay or Cashfree — TEST/SANDBOX mode only
Cache/Queue: Redis via Upstash (serverless, free tier: 500K commands/month, 256MB, no card needed)
Hosting:    Frontend → Vercel (Hobby) | Backend → Render (Free Web Service)
```

## Non-negotiable ground rules (paste this with every phase prompt)

```
- Write production-quality code, not placeholders. No "TODO: implement this later."
- Every API route needs input validation and error handling (try/catch, proper status codes).
- Never hardcode secrets — use environment variables (.env, and list them in .env.example).
- Passwords must be bcrypt-hashed. JWT access tokens expire in 15 min, refresh in 7 days.
- Add rate-limiting on /login, /signup, /otp routes (e.g. express-rate-limit).
- Mobile-first responsive design — test at 375px, 768px, 1440px widths.
- After building each feature, list exactly how I should manually test it before we continue.
- If something can't work on a free tier (e.g. persistent connections on serverless), tell me instead of silently faking it.
```

---

## Real Data & Multi-User Rules (apply to every phase below)

The seed/mock data mentioned in Phases 9, 11, 17, 20, 21, 22 is a **starting point to develop against**, not a permanent fixture. Once auth (Phase 1) exists, the app must run on real, per-user data:

```
- Every record (profile, chat, cart, order, post, listing, wallet balance) is scoped to
  req.user.id from the verified JWT — never a hardcoded test user ID, never a shared
  global array/object in server memory.
- Two different logged-in accounts must NEVER see each other's private data (cart, DMs,
  order history, wallet) unless a feature explicitly makes it public (e.g. Phase 12/13 feeds).
- Seed data in Phase 9/11/21/22 is only there so the catalog isn't empty on day one — the
  admin panels built in those phases must let a real logged-in user add/edit real listings,
  and those changes must persist in MongoDB, not reset on server restart.
- What still stays simulated no matter how "real" the rest of the app gets: actual money
  settlement, actual delivery/ride dispatch, actual flight/train/hotel inventory. That's
  the licensing/regulatory line from the top of this document, not a data problem you can
  code your way past.
```

## Where Redis Actually Helps (add via Upstash, not everywhere just to use it)

Redis isn't needed for every phase — only add it where it solves a real problem:

| Phase | What goes in Redis | Why not just MongoDB |
|---|---|---|
| 1 — Auth | OTP codes, with a TTL (e.g. `EX 600`) | Auto-expires without a cron job cleaning up old codes |
| 1 — Auth | Revoked/blacklisted refresh tokens | Instant logout-everywhere without a DB round-trip on every request |
| 2 — Chat | Online/last-seen presence per user | Presence changes constantly — Redis reads/writes are far cheaper than hitting Mongo every time |
| 2 — Chat | Socket.io Redis adapter | Only needed if you ever run more than one backend instance — lets Socket.io events reach users connected to a *different* server instance |
| 5/9/21/22 — Payments/checkout | Rate limiting for checkout/payment endpoints | `express-rate-limit`'s default in-memory store resets every time Render's free instance spins down; Redis makes the limit survive restarts |
| 17 — Omegle-style | The waiting-to-be-matched queue | A Redis list is exactly the right structure for "who's waiting" — push on join, pop two to match |
| 9/12/13/15 — Feeds/catalogs | Short-TTL cache of expensive read queries (product listings, home feed) | Cuts repeated MongoDB load for data that doesn't need to be millisecond-fresh |

```
Add REDIS_URL / UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN as env vars.
Use the official @upstash/redis package (HTTP-based, works fine on Render's free tier
and doesn't need a persistent TCP connection like traditional Redis clients do).

TEST CHECKLIST for whichever Redis use case you add:
[ ] OTP/queue/cache entries actually expire on their own (check with TTL, don't just trust it)
[ ] Logging out on one device blacklists that refresh token without affecting other devices
[ ] Killing and restarting the backend doesn't wipe rate-limit counters or the match queue
```

---

## Phase 1 — Project Setup & Auth

```
Set up a monorepo with /client (React+Vite+Tailwind) and /server (Node+Express+MongoDB).
Build email-based auth:
- Signup: name, email, password → hash password, send OTP to email (use Nodemailer with
  a free SMTP like Gmail App Password or Resend free tier), verify OTP, create user.
- Login: email + password → JWT access + refresh token, set refresh token as httpOnly cookie.
- Protected route middleware that verifies JWT.
- Basic profile page: name, avatar upload (Cloudinary), bio, status text.
- Forgot password flow via email OTP.

TEST CHECKLIST before moving on:
[ ] Signup fails gracefully on duplicate email / weak password
[ ] OTP email actually arrives and expires after 10 minutes
[ ] Login returns a working JWT; protected route rejects requests without it
[ ] Refresh token flow renews access token without re-login
[ ] Profile picture uploads and displays correctly
```

## Phase 2 — Real-time 1:1 & Group Chat

```
Add Socket.io. Build:
- 1:1 chat: text messages, delivered/read receipts, typing indicator, online/last-seen status
- Group chat: create group, add/remove members, group admin controls, group avatar/name
- Image messages via Cloudinary, message timestamps, infinite-scroll message history (paginated)
- Message search within a conversation
- Store messages in MongoDB with proper indexes (conversationId, createdAt)

TEST CHECKLIST:
[ ] Open two browser tabs as two different users — messages arrive instantly, no refresh
[ ] Typing indicator shows/hides correctly
[ ] Read receipts update in real time
[ ] Reconnecting after losing internet doesn't duplicate or drop messages
[ ] Group of 5+ members: messages and membership changes sync to everyone
```

## Phase 3 — Voice & Video Calling (WebRTC)

```
Add 1:1 voice and video calling using WebRTC, with Socket.io as the signaling channel.
- Call invite/accept/reject/end flow with ringing UI
- Use Google's public STUN server for same-network testing:
  stun:stun.l.google.com:19302
- Add a free TURN server (Open Relay Project / Metered.ca free credentials) as fallback,
  since STUN alone fails across most mobile-data/corporate networks
- Mute/unmute, camera on/off, call duration timer
- Handle: caller cancels before answer, callee busy, connection drops mid-call

TEST CHECKLIST:
[ ] Call works between two tabs on the same wifi (STUN only)
[ ] Call works between wifi and mobile data (TURN required — this is the real test)
[ ] Ending the call from either side cleans up both peer connections
[ ] Mute/camera toggle actually stops the media track, not just the UI icon
```

## Phase 4 — Moments / Status (Stories)

```
Add a "Moments" feed:
- Post text/image/video updates, auto-expire after 24 hours (cron job or TTL index in MongoDB)
- Feed shows only your contacts' moments, newest first
- Like + comment on a moment
- Story-style viewer (tap through contacts' stories, progress bar per story)

TEST CHECKLIST:
[ ] A moment disappears from the feed automatically after 24h (test with a short TTL first)
[ ] Only mutual contacts can see each other's moments
[ ] Story viewer advances correctly and doesn't crash on the last story
```

## Phase 5 — Mock Wallet (UPI-style, sandbox only)

```
Add a wallet screen:
- Integrate Razorpay or Cashfree in TEST MODE ONLY (use their sandbox API keys)
- "Send money" flow: pick a contact, enter amount, confirm via sandbox UPI test flow
- Transaction history list with status (success/pending/failed)
- Clearly label this as a demo/sandbox wallet in the UI — do not claim it moves real money

TEST CHECKLIST:
[ ] Sandbox payment completes and appears in transaction history
[ ] Failed/declined sandbox payment shows a proper error state, not a silent failure
```

## Phase 6 — Premium UI Polish

```
- Dark/light theme toggle (persist choice)
- Framer Motion: message bubble entrance, page transitions, button micro-interactions
- Skeleton loaders instead of blank screens while data loads
- PWA manifest + service worker so it's installable on mobile
- Lighthouse audit: fix anything below 90 on Performance/Accessibility

TEST CHECKLIST:
[ ] App is usable one-handed on a 375px-wide screen
[ ] Lighthouse Performance + Accessibility both ≥ 90
[ ] "Add to home screen" works on Android Chrome
```

## Phase 7 — Full Pre-Deploy Test Pass

```
[ ] Every button/link on every screen does something (no dead UI)
[ ] All forms show validation errors instead of failing silently
[ ] Refreshing mid-flow (e.g. during a call) doesn't crash the app
[ ] No secrets/API keys visible in browser devtools → Network/Sources tabs
[ ] CORS locked to your actual frontend domain, not "*"
[ ] Test on Chrome, Safari, and one Android + one iOS device if possible
```

## Phase 8 — Deploy (Free Tier)

```
1. Push /client and /server as separate repos (or a monorepo with two build configs).
2. Backend → Render:
   - New → Web Service → connect repo → root dir /server
   - Add env vars: MONGODB_URI, JWT_SECRET, CLOUDINARY_*, TURN_*, RAZORPAY_TEST_KEY,
     UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN
   - Free instance: expect ~30-60s cold start after 15 min idle. Fine for a demo;
     Render's $7/mo Starter removes this if you want always-on for interviews/demos.
3. Frontend → Vercel:
   - Import repo → root dir /client → set VITE_API_URL to your Render backend URL
   - Vercel Hobby is free forever for personal/portfolio use (not for commercial use)
4. Database → MongoDB Atlas free M0 cluster, whitelist Render's IP (or 0.0.0.0/0 for demo)
5. Point custom domain (optional) from Vercel; backend can stay on the onrender.com subdomain
```

---

Every remaining app you originally listed is mapped to a phase below (9–22). Each is a **realistic, demo-quality module** — a genuine, working feature set you can build and show off — not a literal rebuild of a billion-dollar company's backend. Do these one at a time, same as Phases 1–8, and only after Chatly's core is deployed and stable.

## Phase 9 — E-Commerce Module (Amazon/Flipkart-style)

Reuses your existing auth/user system from Phase 1 — don't rebuild login for this.

```
Add a single-seller online store section to the app:
- Product catalog: seed mock data (categories, name, price, images via Cloudinary, stock count)
- Search + filter (category, price range) + sort (price, newest, rating)
- Product detail page: image gallery, description, star rating, reviews (users who bought can review)
- Cart: add/remove/update quantity, persisted per user in MongoDB (not just localStorage)
- Wishlist
- Checkout: Razorpay/Cashfree TEST/SANDBOX mode only — same sandbox approach as the wallet in Phase 5
- Order history: status progresses Placed → Packed → Shipped → Delivered
  (simulate status changes via a simple admin panel or a timed cron job — no real logistics integration)
- Basic admin view to add/edit products and update order status
  (this is a single-seller store — real multi-vendor onboarding + seller payouts is its own separate
  system, don't try to build that here)

TEST CHECKLIST:
[ ] Cart persists across logout/login and page refresh
[ ] Checkout completes in sandbox mode and creates a real order record in the DB
[ ] Stock count decrements on purchase and blocks checkout when stock hits 0
[ ] Order status changes in the admin panel reflect correctly in the customer's order history
[ ] Search handles empty results and special characters without breaking
```

## Phase 10 — Telegram-style Channels & Broadcast

```
Add a "Channels" section, separate from regular chats:
- Public channels: anyone can join/follow, only admins can post (one-way broadcast)
- Channel discovery/search page
- Subscriber count, pinned messages
- Reuses your Phase 2 Socket.io setup for real-time delivery of new posts

TEST CHECKLIST:
[ ] Non-admin members can view but not post in a channel
[ ] New channel post reaches all subscribers in real time
[ ] Search finds channels by name/description
```

## Phase 11 — WhatsApp Business-style Profile & Catalog

```
Add a "Business Account" toggle on user profiles:
- Business profile fields: category, address, hours, website
- Product/service catalog (reuse Phase 9's product schema, scoped to one seller)
- Quick-reply templates and an "away message" auto-responder in chat
- Basic label/tagging system for conversations (e.g. "New customer", "Order placed")

TEST CHECKLIST:
[ ] Switching a personal account to Business shows the extra profile fields
[ ] Auto-responder fires only when the business is marked "away"
[ ] Catalog items can be shared directly into a chat as a message card
```

## Phase 12 — Facebook-style Public Feed & Friends

```
Add a public/friends feed, separate from the private Moments in Phase 4:
- Text/photo posts with likes, comments, and nested comment replies
- Friend request → accept/reject flow (distinct from your existing "contacts")
- Feed shows posts from friends only, newest-first (no ranking algorithm needed for v1)
- Tag friends in a post

TEST CHECKLIST:
[ ] Feed only shows posts from accepted friends, never pending/rejected ones
[ ] Comment replies nest correctly and don't break past 3+ levels deep
[ ] Unfriending someone removes their posts from your feed immediately
```

## Phase 13 — X-style Microblogging

```
Add short-form public posts (max ~280 chars):
- Post, repost (with optional quote text), reply-thread view
- Hashtags: clicking one shows all posts using it
- Public profile page showing a user's post history and follower/following counts
- Follow/unfollow (one-directional, unlike Phase 12's mutual friends)

TEST CHECKLIST:
[ ] Reposting doesn't duplicate the original post's like/reply counts
[ ] Hashtag page updates in real time as new posts use that tag
[ ] Follow/unfollow updates your home feed immediately
```

## Phase 14 — LinkedIn-style Professional Network

```
Add a professional profile mode:
- Extended profile: work experience, education, skills (with "endorse" button)
- Connection requests (separate network from Phase 12's friends)
- Simple post feed for professional updates
- Basic job-posting board: post a listing, apply with a message (no resume parsing needed)

TEST CHECKLIST:
[ ] Endorsing a skill increments its count once per user, not on every click
[ ] Job applications reach the poster and show up in an "Applicants" list
[ ] Connections-only visibility setting actually hides the profile from non-connections
```

## Phase 15 — Reddit-style Communities

```
Add topic-based communities ("subs"):
- Create/join a community, community rules + description
- Text/link/image posts within a community
- Upvote/downvote with a score, sort by Hot/New/Top
- Threaded comments with their own up/downvotes

TEST CHECKLIST:
[ ] Score updates correctly when a vote is changed (up→down, not just added)
[ ] "Hot" sort actually differs from "New" (use a basic score+recency formula, not just score)
[ ] Deeply nested comment threads (5+ levels) still render without breaking layout
```

## Phase 16 — Discord-style Servers

```
Add "Servers" with multiple channels inside them:
- Create a server, invite via link/code, role-based permissions (admin/mod/member)
- Multiple text channels per server
- A voice channel using the WebRTC groundwork from Phase 3, extended to group calls
  (this is the hardest part of this phase — group WebRTC needs either a mesh connection
  for small groups (~4 people max works reliably) or an SFU media server for more, which
  free hosting can't run well. Cap group voice at 4 people for this build.)

TEST CHECKLIST:
[ ] Roles actually restrict actions (e.g. only admins can delete channels)
[ ] Invite link/code successfully adds a new member to the correct server
[ ] Group voice channel handles 3-4 simultaneous participants without audio breaking up
```

## Phase 17 — Omegle-style Random Chat

```
Add an anonymous random-match chat mode:
- "Start chatting" button queues the user and pairs them with another waiting stranger
- Text or video mode toggle (reuses Phase 3's WebRTC for video)
- "Next" button to disconnect and re-queue
- Basic safety: report button, and a simple keyword filter that ends the chat on flagged content
  (a real moderation system needs much more than this — treat this as a portfolio-scope safety net,
  not production-grade moderation)

TEST CHECKLIST:
[ ] Two separate users clicking "Start" get correctly paired with each other, not themselves
[ ] "Next" cleanly disconnects the current pair and re-queues both users
[ ] Report button logs the report with a timestamp and both user IDs
```

## Phase 18 — Tinder-style Swipe & Match

```
Add a discovery/swipe screen:
- Card stack UI: swipe right (like) / left (pass), powered by Framer Motion drag gestures
- Match only when both users swipe right on each other → unlocks a chat (reuse Phase 2)
- Basic filters: age range, distance (use a simple stored lat/long, no live GPS needed)
- Dating-specific profile fields: photos, prompts/bio, interests

TEST CHECKLIST:
[ ] A one-sided swipe never opens a chat — only mutual right-swipes do
[ ] Filters actually narrow the card stack (test with seeded data outside the filter range)
[ ] Swiped-on profiles never reappear in the same user's stack
```

## Phase 19 — Instagram/Snapchat-style Photo & Reels Feed

```
Extend Phase 4's Moments into a full photo/video feed:
- Grid profile view of a user's posts (Instagram-style)
- Short vertical video posts ("Reels") with autoplay-on-scroll
- Basic photo filters/overlays applied client-side (CSS filters or a canvas-based effect,
  not real AR face-tracking — that needs a dedicated ML library and is its own project)
- Disappearing 1:1 photo messages (opens once, then marked as viewed)

TEST CHECKLIST:
[ ] Reels autoplay only when scrolled into view, and pause when scrolled away (perf matters here)
[ ] A disappearing photo message can't be reopened after being marked viewed
[ ] Grid view loads efficiently with pagination, not all images at once
```

## Phase 20 — Uber/Rapido-style Ride Booking (mock)

```
Add a ride-booking flow using simulated data, not real drivers:
- Pickup/drop pin selection on a map (use a free tier map: Leaflet + OpenStreetMap, no API key needed)
- "Find a ride" triggers a mock driver match from a seeded list of fake drivers
- Simulated driver location moving toward pickup (animate a marker along a route, faked with
  setInterval — there is no real GPS/fleet data here)
- Fare estimate (simple distance × rate formula), ride status (Requested → Accepted → In Progress → Completed)

TEST CHECKLIST:
[ ] Map correctly places pickup/drop pins from user taps/clicks
[ ] Mock driver marker animates smoothly from start to pickup point
[ ] Ride status updates trigger correctly and can't be skipped out of order
```

## Phase 21 — Swiggy/Domino's-style Food Delivery (mock)

```
Reuse Phase 9's cart/checkout logic, adapted for food:
- Restaurant listing with cuisine filter, seeded mock menu data
- Menu page → add items to cart → checkout (same sandbox payment as Phase 9)
- Order tracking: Placed → Preparing → Out for Delivery → Delivered
  (simulate delivery partner location the same way as Phase 20's mock driver)
- Reorder button that repopulates the cart from a past order

TEST CHECKLIST:
[ ] Cart correctly blocks mixing items from two different restaurants in one order
[ ] Order tracking status can't jump backward or skip a stage
[ ] Reorder restores the exact same items and quantities as the original order
```

## Phase 22 — OYO/Flight/Train-style Booking (mock)

```
Add a travel booking section covering hotels + flights/trains with seeded mock inventory:
- Hotel search: city, check-in/out dates, guest count → results from seeded mock listings
- Flight/train search: source, destination, date → seeded mock schedule results
- Booking flow with seat/room selection → sandbox payment (same as Phase 9/21) → e-ticket/confirmation
- "My Bookings" page with cancel option (mock refund, no real payment reversal needed)

Note: this phase is intentionally mock-only. Real IRCTC/GDS or hotel-inventory access requires a
paid, KYC'd partnership — there's no free/open API for real ticket or room inventory.

TEST CHECKLIST:
[ ] Search results respect the date/guest filters, not just returning everything
[ ] Booking a room/seat that's already fully booked in the mock data is correctly blocked
[ ] Cancelling a booking updates "My Bookings" and frees up the mock inventory for others
```

---

That's the full roadmap, Phase 1 through 22. Build and test them in order — skipping ahead is how "everything half-works" happens.
