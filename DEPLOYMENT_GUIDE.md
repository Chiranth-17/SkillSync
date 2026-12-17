# SkillSync (BIET) - Render Full-Stack Deployment Guide

## Architecture
This project is configured for **single-service full-stack deployment on Render**:
- **Build (`npm run render-build`)**: Installs backend dependencies, installs frontend dependencies (`--include=dev`), and builds the React/Vite app into `frontend/dist/`.
- **Start (`npm start`)**: Runs `backend/server.js`, which serves:
  - `/api/*` REST endpoints (including `/api/health` and `/api/biet-verification/*`)
  - Socket.IO WebSocket connections on the same origin
  - Built React static assets & SPA routing from `frontend/dist/`

Because frontend, API, and Socket.IO share the same Render HTTPS origin, there are no cross-origin cookie or CORS issues.

---

## Option 1: Deploy via Render Blueprint (`render.yaml`) (Recommended)
1. Push this repository to GitHub (`origin` branch `main`).
2. Open [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint**.
3. Connect the `SkillSync` repository. Render reads `render.yaml` automatically.
4. Fill in the prompted environment variables:
   - `MONGO_URI` — Your MongoDB Atlas connection string
   - `EMAIL_API_KEY` — SendGrid API key (or switch `EMAIL_PROVIDER=nodemailer` and set `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`)
   - `EMAIL_FROM` — Verified sender email address (e.g., `noreply@yourdomain.com` or your Gmail if using Nodemailer)
5. Click **Apply** and wait for the build & health check (`/api/health`) to turn green.

---

## Option 2: Manual Render Web Service Setup
1. Open [dashboard.render.com](https://dashboard.render.com) → **New +** → **Web Service**.
2. Connect your GitHub repository.
3. Configure:
   - **Environment / Runtime**: `Node`
   - **Root Directory**: *(leave empty — project root)*
   - **Build Command**: `npm run render-build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
4. Set Environment Variables:

```env
NODE_ENV=production
MONGO_URI=mongodb+srv://user:pass@cluster.mongodb.net/skill-swap?retryWrites=true&w=majority
JWT_SECRET=<random-32+-char-secret>
REFRESH_TOKEN_SECRET=<random-32+-char-secret>

# BIET USN Verification
BIET_VERIFICATION_ENABLED=true
BIET_OTP_EXPIRY_MINUTES=10

# Email (SendGrid recommended on Render)
EMAIL_ENABLED=true
EMAIL_PROVIDER=sendgrid
EMAIL_API_KEY=SG.xxxxxxxxxxxx
EMAIL_FROM=verified-sender@yourdomain.com

# Or Nodemailer / Gmail SMTP:
# EMAIL_PROVIDER=nodemailer
# EMAIL_HOST=smtp.gmail.com
# EMAIL_PORT=587
# EMAIL_USER=your-email@gmail.com
# EMAIL_PASS=your-16-char-app-password
# EMAIL_FROM=your-email@gmail.com

# Optional Cloudinary (for avatars & demo videos)
CLOUDINARY_CLOUD_NAME=xxx
CLOUDINARY_API_KEY=xxx
CLOUDINARY_API_SECRET=xxx

# Optional OAuth
GOOGLE_CLIENT_ID=xxx
GOOGLE_CLIENT_SECRET=xxx
GOOGLE_CALLBACK_URL=https://<your-service>.onrender.com/api/oauth/google/callback
GITHUB_CLIENT_ID=xxx
GITHUB_CLIENT_SECRET=xxx
GITHUB_CALLBACK_URL=https://<your-service>.onrender.com/api/oauth/github/callback
```

> **Note:** On MongoDB Atlas, make sure **Network Access** allows `0.0.0.0/0` (Render uses dynamic outbound IPs).

---

## Testing Full-Stack Production Mode Locally
```bash
npm run render-build
NODE_ENV=production npm start
```
Then visit `http://localhost:5000` (or whatever `PORT` is set in `backend/.env`) — Express will serve both the React frontend and `/api/*` + Socket.IO from the same port.