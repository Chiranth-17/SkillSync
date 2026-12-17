// routes/oauth.js (modify callback handlers)
const express = require('express');
const passport = require('passport');
const { createAccessToken, createRefreshToken } = require('../utils/tokenService');
const RefreshToken = require('../models/RefreshToken');

const router = express.Router();

const getOAuthCookieOpts = (maxAge) => {
  const isProd = process.env.NODE_ENV === 'production';
  const secure = process.env.COOKIE_SECURE !== undefined
    ? process.env.COOKIE_SECURE === 'true'
    : isProd;
  const sameSite = process.env.COOKIE_SAMESITE || 'lax';
  const domain = process.env.COOKIE_DOMAIN && process.env.COOKIE_DOMAIN.length ? process.env.COOKIE_DOMAIN : undefined;
  const opts = { httpOnly: true, secure, sameSite, maxAge };
  if (domain) opts.domain = domain;
  return opts;
};

const getOAuthRedirectBase = () => {
  if (process.env.OAUTH_REDIRECT_URL) return process.env.OAUTH_REDIRECT_URL;
  const base = process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173';
  return `${base.replace(/\/$/, '')}/auth/callback`;
};

const parseTTL = (ttl) => {
  if (!ttl) return 15 * 60 * 1000;
  if (ttl.endsWith('d')) return parseInt(ttl.slice(0, -1), 10) * 24 * 60 * 60 * 1000;
  if (ttl.endsWith('h')) return parseInt(ttl.slice(0, -1), 10) * 60 * 60 * 1000;
  if (ttl.endsWith('m')) return parseInt(ttl.slice(0, -1), 10) * 60 * 1000;
  return 15 * 60 * 1000;
};

// start flows...
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'], session: false }));

router.get('/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: '/api/oauth/failure' }),
  async (req, res) => {
    const user = req.user;
    const accessToken = createAccessToken({ id: user._id });
    const refreshToken = await createRefreshToken(user._id);

    const accessTTL = parseTTL(process.env.ACCESS_TOKEN_EXPIRES_IN || '15m');
    const refreshTTL = parseTTL(process.env.REFRESH_TOKEN_EXPIRES_IN || '7d');

    res.cookie('accessToken', accessToken, getOAuthCookieOpts(accessTTL));
    res.cookie('refreshToken', refreshToken, getOAuthCookieOpts(refreshTTL));

    return res.redirect(getOAuthRedirectBase() + '?oauth=success');
  }
);

// github similarly
router.get('/github', passport.authenticate('github', { scope: ['user:email'], session: false }));

router.get('/github/callback',
  passport.authenticate('github', { session: false, failureRedirect: '/api/oauth/failure' }),
  async (req, res) => {
    const user = req.user;
    const accessToken = createAccessToken({ id: user._id });
    const refreshToken = await createRefreshToken(user._id);

    const accessTTL = parseTTL(process.env.ACCESS_TOKEN_EXPIRES_IN || '15m');
    const refreshTTL = parseTTL(process.env.REFRESH_TOKEN_EXPIRES_IN || '7d');

    res.cookie('accessToken', accessToken, getOAuthCookieOpts(accessTTL));
    res.cookie('refreshToken', refreshToken, getOAuthCookieOpts(refreshTTL));

    return res.redirect(getOAuthRedirectBase() + '?oauth=success');
  }
);

router.get('/failure', (req, res) => {
  return res.status(401).json({ message: 'OAuth authentication failed' });
});

module.exports = router;
