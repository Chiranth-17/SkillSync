# SkillSync (BIET) - Render Full-Stack Deployment Guide

## Architecture
This project is configured for **single-service full-stack deployment on Render**:
- **Build (`npm run render-build`)**: Installs backend dependencies, installs frontend dependencies (`--include=dev`), and builds the React/Vite app into `frontend/dist/`.
- **Start (`npm start`)**: Runs `backend/server.js`, which serves:
  - `/api/*` REST endpoints (including `/api/health` and `/api/biet-verification/*`)
  - Socket.IO WebSocket connections on the same origin
  - Built React static assets & SPA routing from `frontend/dist/`

Because frontend, API, and Socket.IO share the same Render HTTPS origin, there are no cross-origin cookie or CORS issues.

## Deployment requirements and verification

- Use a hosted MongoDB database such as Atlas. The current local database at
  `127.0.0.1` cannot be reached by Render. Do not upload local database contents
  or credentials to GitHub. Enter the hosted `MONGO_URI` privately in Render.
- Render free web services block outbound SMTP on ports 25, 465 and 587.
  Use the existing SendGrid API integration (`EMAIL_PROVIDER=sendgrid`), an
  `EMAIL_API_KEY`, and a verified `EMAIL_FROM` sender. Local Gmail SMTP settings
  will not work on the free tier. See https://render.com/docs/outbound-connections.
- Keep `COOKIE_SECURE=true` on Render. Do not copy local `.env` settings wholesale:
  they include local URLs and development cookie settings. Configure OAuth
  callbacks separately using the deployed HTTPS URL if enabling social sign-in.
- `frontend/.env.production` selects `/api` and the current origin for Socket.IO.
  Render environment variables override it when split hosting is intentional.
- `/api/health` returns 200 only while MongoDB is connected; it returns 503
  when the database is unavailable. A successful frontend build alone does not
  establish that login, verification or other database features work.
- BIET verification validates the supported USN format and ownership of the
  logged-in personal email. It does not consult a college enrollment roster.
  Enrollment verification requires a trusted roster or a separate review process.

Run the controller regression suite with `npm test --prefix backend`.
It uses isolated persistence and email substitutes; it sends no real OTP email.
Build production assets with `npm run build --prefix frontend`.

Before calling the public deployment complete, check the homepage and a direct
SPA route, `/api/health`, signup/login, the BIET profile section, real OTP
delivery with the configured sender, and authenticated chat.

The deployment service created for this checkout is
https://dashboard.render.com/web/srv-dchn5puq1p3s73d5f2s0 and its assigned public
URL is https://skillsync-biet.onrender.com. It deploys branch
`codex/biet-render-deployment` automatically. The assigned URL is not evidence
of a healthy deployment: missing `MONGO_URI` prevents its health check passing.

Compatible dependency fixes were applied to the lockfiles. The backend audit
still flags major upgrades for Mongoose/MongoDB (critical), Cloudinary and its
storage adapter (high), Nodemailer (high), and the ESLint dependency chain
(moderate). These need a separate compatibility review before treating this
demo as production ready. Do not apply `npm audit fix --force` blindly.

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
