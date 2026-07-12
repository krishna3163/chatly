# Chatly — Deployment Guide (Free Tier)

Follow these steps to deploy the application on free-tier friendly platforms (Render, Vercel, and MongoDB Atlas).

## 1. Database Setup: MongoDB Atlas
1. Sign up for a free account on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Create a new Shared Cluster (M0 Free tier) in your preferred region.
3. Under **Database Access**, create a user with a secure password (make a note of it).
4. Under **Network Access**, add `0.0.0.0/0` (whitelist all IPs) to allow Render's servers to connect.
5. In the cluster dashboard, click **Connect** → **Drivers** → Copy the Connection String. It looks like:
   `mongodb+srv://<username>:<password>@cluster0.xxxx.mongodb.net/?retryWrites=true&w=majority`
   *Remember to replace `<username>` and `<password>` with your created database user credentials.*

## 2. Backend Setup: Render
1. Create an account on [Render](https://render.com/).
2. Push your code repository containing the `/server` folder to GitHub.
3. In Render, click **New** → **Web Service** → Connect your GitHub repository.
4. Set the following details:
   - **Name**: `chatly-server`
   - **Root Directory**: `server`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node index.js`
5. Go to the **Environment** tab and add the following keys:
   - `PORT`: `5000` (or leave empty)
   - `MONGODB_URI`: *Your MongoDB Atlas Connection String*
   - `JWT_SECRET`: *A secure random string (e.g. 32+ characters)*
   - `JWT_REFRESH_SECRET`: *Another secure random string*
   - `CLIENT_URL`: *Your Vercel deployment URL (e.g., https://your-app.vercel.app)*
   - *Optional:* Nodemailer config (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`)
   - *Optional:* Cloudinary config (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`)
6. Copy the generated Render URL (e.g., `https://chatly-server.onrender.com`) after deployment completes.

## 3. Frontend Setup: Vercel
1. Create an account on [Vercel](https://vercel.com/).
2. Click **Add New** → **Project** → Connect your GitHub repository.
3. Set the following details:
   - **Root Directory**: `client`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Under **Environment Variables**, add:
   - `VITE_API_URL`: *Your copied Render backend URL*
5. Click **Deploy**. Vercel will build and serve your app.

---

*Note: Free Render instances spin down after 15 minutes of inactivity. The first request after spin-down might take 30-50 seconds (cold start) to load.*
