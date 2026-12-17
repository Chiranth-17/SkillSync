const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const bcrypt = require('bcryptjs');
const { parseBIETUSN } = require('../utils/bietUsn');

// Exercise the real controller and password hashing without sending mail or
// changing a developer's database. Only the persistence and mail boundaries vary.
function fixture(options = {}) {
  const state = { record: null, sent: null, writes: 0 };
  const user = { id: 'user-1', name: 'Student', email: 'student@gmail.com',
    isVerified: false, async save() { state.writes++; } };
  const models = {
    '../models/User': {
      findById() { return Object.assign(Promise.resolve(user), { select() { return Promise.resolve(user); } }); },
      async findOne() { return null; }
    },
    '../models/BIETVerification': {
      async findOne(query) {
        if (query.userId === user.id) return state.record;
        return options.duplicate ? { usn: '4BD23CS001' } : null;
      },
      async findOneAndUpdate(query, values) {
        state.writes++;
        state.record = { ...values, async save() { state.writes++; } };
        return state.record;
      }
    },
    '../services/emailService': { async sendBIETVerificationOTP(data) {
      state.sent = data;
      return options.mailResult || { success: true };
    } },
    '../utils/emailValidation': { async validateEmailStrict() {
      return options.invalidEmail ? { isValid: false, error: 'Undeliverable email' } : { isValid: true };
    } }
  };
  const sandbox = { exports: {}, process: { env: { ...options.env } }, console: { error() {} },
    require(id) { return models[id] || require(id); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../controllers/bietVerificationController.js'), 'utf8'), sandbox);
  async function call(action, body = {}) {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(data) { this.body = data; return this; } };
    await sandbox.exports[action]({ user: { id: user.id }, body }, res, err => { throw err; });
    return res;
  }
  return { state, user, call };
}

test('USN parsing normalizes case, detects branch and lateral entry, and rejects invalid inputs', () => {
  const date = new Date('2026-12-17T12:00:00Z');
  assert.equal(parseBIETUSN(' 4bd25cs001 ', date).year, 2);
  assert.equal(parseBIETUSN('4BD25CS401', date).year, 3);
  assert.equal(parseBIETUSN('4BD25MCA01', date).year, 2);
  for (const usn of ['', '1RV23CS001', '4BD23ZZ001', '4BD23CS000', '4BD99CS001']) {
    assert.equal(parseBIETUSN(usn, date).valid, false, usn);
  }
});

test('frontend and backend agree on USN parsing', async () => {
  const frontend = await import('../../frontend/src/utils/bietUsn.js');
  for (const usn of ['4BD23CS001', '4bd25ec401', '4BD25MBA01', '4BD23ZZ001', '4BD23CS000', 'wrong']) {
    const back = parseBIETUSN(usn);
    const front = frontend.parseBIETUSN(usn);
    assert.equal(front.valid, back.valid);
    if (back.valid) assert.deepEqual(front, back);
  }
});

test('OTP is sent only to the account email and stored as a hash', async () => {
  const f = fixture();
  const res = await f.call('startVerification', { usn: '4bd23cs001' });
  assert.equal(res.code, 200);
  assert.equal(f.state.sent.email, f.user.email);
  assert.match(f.state.sent.otp, /^\d{6}$/);
  assert.notEqual(f.state.record.otp, f.state.sent.otp);
  assert.equal(await bcrypt.compare(f.state.sent.otp, f.state.record.otp), true);
  assert.equal(res.body.otp, undefined);
});

test('email substitution and malformed email payloads are rejected', async () => {
  for (const email of ['someone@gmail.com', { address: 'student@gmail.com' }]) {
    const f = fixture();
    assert.equal((await f.call('startVerification', { usn: '4BD23CS001', email })).code, 403);
    assert.equal(f.state.sent, null);
  }
});

test('invalid USNs, undeliverable mail and duplicate USNs never send an OTP', async () => {
  for (const [options, usn, code] of [[{}, '4BD23ZZ001', 400], [{ invalidEmail: true }, '4BD23CS001', 400], [{ duplicate: true }, '4BD23CS001', 409]]) {
    const f = fixture(options);
    assert.equal((await f.call('startVerification', { usn })).code, code);
    assert.equal(f.state.sent, null);
  }
});

test('failed or skipped email does not save a pending verification', async () => {
  for (const mailResult of [{ success: false }, { success: true, skipped: true }]) {
    const f = fixture({ mailResult });
    assert.equal((await f.call('startVerification', { usn: '4BD23CS001' })).code, 500);
    assert.equal(f.state.writes, 0);
  }
});

test('disabled verification blocks both OTP endpoints', async () => {
  const f = fixture({ env: { BIET_VERIFICATION_ENABLED: 'false' } });
  assert.equal((await f.call('startVerification', { usn: '4BD23CS001' })).code, 503);
  assert.equal((await f.call('verifyOTP', { otp: '123456' })).code, 503);
});

test('invalid expiry configuration falls back to ten minutes', async () => {
  const f = fixture({ env: { BIET_OTP_EXPIRY_MINUTES: 'invalid' } });
  await f.call('startVerification', { usn: '4BD23CS001' });
  assert.equal(f.state.sent.expiryMinutes, 10);
  assert.ok(f.state.record.otpExpiresAt.getTime() > Date.now());
});

test('OTP resend cooldown prevents additional email', async () => {
  const f = fixture();
  await f.call('startVerification', { usn: '4BD23CS001' });
  const res = await f.call('startVerification', { usn: '4BD23CS001' });
  assert.equal(res.code, 429);
  assert.ok(res.body.retryAfterSeconds > 0);
});

test('valid OTP sets the profile and cannot be reused', async () => {
  const f = fixture();
  await f.call('startVerification', { usn: '4BD23CS001' });
  const otp = f.state.sent.otp;
  assert.equal((await f.call('verifyOTP', { otp })).code, 200);
  assert.equal(f.user.bietProfile.usn, '4BD23CS001');
  assert.equal(f.state.record.status, 'verified');
  assert.equal(f.state.record.otp, undefined);
  assert.equal((await f.call('verifyOTP', { otp })).code, 404);
});

test('expired OTP is rejected', async () => {
  const f = fixture();
  await f.call('startVerification', { usn: '4BD23CS001' });
  f.state.record.otpExpiresAt = new Date(Date.now() - 1000);
  assert.equal((await f.call('verifyOTP', { otp: f.state.sent.otp })).code, 400);
  assert.equal(f.user.isVerified, false);
});

test('five wrong OTP attempts lock out even a correct code', async () => {
  const f = fixture();
  await f.call('startVerification', { usn: '4BD23CS001' });
  for (let i = 0; i < 5; i++) assert.equal((await f.call('verifyOTP', { otp: '000000' })).code, 400);
  assert.equal((await f.call('verifyOTP', { otp: f.state.sent.otp })).code, 429);
  assert.equal(f.user.isVerified, false);
});

test('changed account email cannot complete a pending verification', async () => {
  const f = fixture();
  await f.call('startVerification', { usn: '4BD23CS001' });
  f.user.email = 'different@gmail.com';
  assert.equal((await f.call('verifyOTP', { otp: f.state.sent.otp })).code, 403);
});

test('expired verification blocks profile edits and reports an inactive badge', async () => {
  const f = fixture();
  f.user.isVerified = true;
  f.state.record = { status: 'verified', expiresAt: new Date(Date.now() - 1000) };
  assert.equal((await f.call('updateBIETProfile', { year: 2 })).code, 403);
  const res = await f.call('getStatus');
  assert.equal(res.body.bietVerified, false);
  assert.equal(res.body.isExpired, true);
});
