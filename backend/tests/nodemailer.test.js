const { test } = require('node:test');
const assert = require('node:assert/strict');
const { smtpOptions } = require('../services/emailProviders/nodemailerProvider');

test('SMTP port 2525 requires STARTTLS and uses the SMTP account credentials', () => {
  const options = smtpOptions({ EMAIL_HOST: 'mail.smtp2go.com', EMAIL_PORT: '2525',
    EMAIL_USER: 'test-smtp-user', EMAIL_PASS: 'test-only-password' });
  assert.equal(options.port, 2525);
  assert.equal(options.secure, false);
  assert.equal(options.requireTLS, true);
  assert.deepEqual(options.auth, { user: 'test-smtp-user', pass: 'test-only-password' });
});

test('implicit TLS remains supported on port 465', () => {
  assert.equal(smtpOptions({ EMAIL_PORT: '465' }, false).secure, true);
});

test('connectivity probes omit authentication and invalid ports are rejected', () => {
  assert.equal(smtpOptions({ EMAIL_PORT: '2525' }, false).auth, undefined);
  assert.throws(() => smtpOptions({ EMAIL_PORT: '2525garbage' }, false), /valid SMTP port/);
  assert.throws(() => smtpOptions({ EMAIL_PORT: '2525' }), /username and password/);
});
