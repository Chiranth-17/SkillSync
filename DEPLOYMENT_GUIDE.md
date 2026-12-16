# Skill Swap - Vercel Deployment Guide

## Project Structure
```
el 3sem/
├── vercel.json          # Vercel configuration (root)
├── frontend/            # React + Vite frontend
│   ├── package.json
│   ├── vite.config.js
│   ├── .env.example
│   └── src/
└── backend/             # Node.js/Express backend (deploy separately)
    ├── package.json
    ├── server.js
    └── ...
```

## Quick Deploy (Frontend Only)

### Option 1: Vercel CLI (Recommended)

1. **Install Vercel CLI:**
   ```bash
   npm install -g vercel@latest
   ```

2. **Login to Vercel:**
   ```bash
   vercel login
   ```

3. **Deploy from frontend directory:**
   ```bash
   cd "C:\Users\chira\OneDrive\Desktop\el 3sem\el 3sem\frontend"
   vercel --prod
   ```

4. **Follow prompts:**
   - Set up and deploy? **Y**
   - Which scope? Select your account
   - Link to existing project? **N** (create new)
   - Project name: `skill-swap-frontend` (or your choice)
   - Directory: `./` (current)
   - Override settings? **N**

### Option 2: Vercel Dashboard (Git Integration)

1. Push your code to GitHub/GitLab/Bitbucket
2. Go to [vercel.com/new](https://vercel.com/new)
3. Import your repository
4. Configure:
   - **Framework Preset:** Vite
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
5. Add Environment Variables (see below)
6. Click **Deploy**

---

## Environment Variables (Required)

Set these in Vercel Dashboard → Project Settings → Environment Variables:

| Variable | Value | Description |
|----------|-------|-------------|
| `VITE_API_URL` | `https://your-backend-url.vercel.app/api` | Your deployed backend API URL |

> **Note:** You must deploy the backend separately (see below) and use its URL here.

---

## Backend Deployment

The backend (Express + Socket.io + MongoDB) **cannot** be fully deployed on Vercel because:
- Vercel Functions don't support long-running WebSocket connections (Socket.io)
- ML services require Python runtime
- MongoDB needs persistent connections

### Recommended Backend Hosting Options:

| Platform | Pros | Setup |
|----------|------|-------|
| **Render** | Free tier, WebSocket support, easy setup | Connect GitHub repo, set root to `backend` |
| **Railway** | Simple, good free tier | Connect GitHub, auto-detects Node.js |
| **Fly.io** | Full control, WebSocket native | `fly launch` in backend dir |
| **Heroku** | Mature, add-ons | `heroku create` in backend dir |

### Backend Environment Variables (set on your chosen platform):

```env
# Required
MONGO_URI=mongodb+srv://user:pass@cluster.mongodb.net/skill-swap
JWT_SECRET=your-super-secret-jwt-key-min-32-chars
PORT=5000

# Frontend URL (for CORS)
FRONTEND_URL=https://your-frontend.vercel.app

# Socket.io
SOCKET_IO_CORS_ORIGIN=https://your-frontend.vercel.app

# Email (choose one)
SENDGRID_API_KEY=sg.xxx
# OR
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# OAuth (optional)
GOOGLE_CLIENT_ID=xxx
GOOGLE_CLIENT_SECRET=xxx
GITHUB_CLIENT_ID=xxx
GITHUB_CLIENT_SECRET=xxx

# Cloudinary (for uploads)
CLOUDINARY_CLOUD_NAME=xxx
CLOUDINARY_API_KEY=xxx
CLOUDINARY_API_SECRET=xxx

# ML Service (if using Python ML)
ML_SERVICE_URL=http://localhost:8000
```

### Deploy Backend to Render (Example):

1. Go to [dashboard.render.com](https://dashboard.render.com)
2. New → Web Service
3. Connect your GitHub repo
4. Settings:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
5. Add all environment variables above
6. Deploy

---

## Full Deployment Checklist

### Frontend (Vercel) ✅
- [ ] `vercel.json` created at root
- [ ] `vite.config.js` updated with build config
- [ ] `.env.example` created
- [ ] `VITE_API_URL` set in Vercel dashboard
- [ ] Deployed successfully

### Backend (Render/Railway/Fly.io) ✅
- [ ] MongoDB Atlas cluster created
- [ ] Backend deployed to hosting platform
- [ ] All environment variables configured
- [ ] Health check endpoint (`/`) returns "SkillSwap API is running..."
- [ ] WebSocket connections work (test with socket.io client)

### Integration ✅
- [ ] Frontend `VITE_API_URL` points to backend URL
- [ ] Backend CORS allows frontend URL
- [ ] Backend `SOCKET_IO_CORS_ORIGIN` allows frontend URL
- [ ] Test login/signup flow
- [ ] Test real-time features (chat, video calls)

---

## Testing Locally Before Deploy

```bash
# Terminal 1: Backend
cd backend
cp .env.example .env  # Configure your values
npm install
npm run dev

# Terminal 2: Frontend
cd frontend
cp .env.example .env.local  # Set VITE_API_URL=http://localhost:5000/api
npm install
npm run dev
```

Visit `http://localhost:5173` - should connect to backend at `http://localhost:5000`

---

## Common Issues & Fixes

| Issue | Fix |
|-------|-----|
| CORS errors | Ensure backend `cors.origin` includes frontend URL |
| Socket.io not connecting | Check `SOCKET_IO_CORS_ORIGIN` matches frontend exactly |
| API 404 on refresh | Vercel rewrites configured in `vercel.json` |
| Build fails | Check Node version (use 18+), clear cache |
| Env vars not working | Must be prefixed with `VITE_` for Vite |

---

## Useful Commands

```bash
# View Vercel deployment logs
vercel logs <deployment-url>

# List deployments
vercel list

# Remove deployment
vercel rm <deployment-url>

# Deploy preview (not production)
vercel
```

---

## Support

- Vercel Docs: https://vercel.com/docs
- Render Docs: https://render.com/docs
- Railway Docs: https://docs.railway.app