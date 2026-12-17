const nodemailer = require('nodemailer');

function smtpOptions(env = process.env, authenticate = true) {
  const host = env.EMAIL_HOST || env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(env.EMAIL_PORT || env.SMTP_PORT || '587');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('EMAIL_PORT must be a valid SMTP port');
  }
  const options = {
    host,
    port,
    secure: env.EMAIL_SECURE === undefined ? port === 465 : env.EMAIL_SECURE === 'true',
    requireTLS: env.EMAIL_REQUIRE_TLS !== 'false',
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  };
  if (authenticate) {
    const user = env.EMAIL_USER || env.SMTP_USER;
    const pass = env.EMAIL_PASSWORD || env.EMAIL_PASS || env.SMTP_PASS;
    if (!user || !pass) throw new Error('SMTP username and password are not configured');
    options.auth = { user, pass };
  }
  return options;
}

class NodemailerProvider {
  constructor() {
    this.transporter = null;
    this.initTransporter();
  }

  initTransporter() {
    try {
      this.transporter = nodemailer.createTransport(smtpOptions());

      console.log('Nodemailer: SMTP transport configured');
    } catch (error) {
      console.error('Nodemailer: Failed to create transport', error.message);
    }
  }

  async verifyConnection({ authenticate = true } = {}) {
    let transport;
    try {
      transport = authenticate ? this.transporter : nodemailer.createTransport(smtpOptions(process.env, false));
      if (!transport) throw new Error('SMTP username and password are not configured');
      await transport.verify();
      return { success: true, authenticated: authenticate };
    } catch (error) {
      return { success: false, authenticated: false, error: error.message };
    } finally {
      if (!authenticate && transport) transport.close();
    }
  }

  async sendEmail({ to, subject, html, text }) {
    try {
      if (!this.transporter) {
        throw new Error('Nodemailer transport not configured');
      }

      const from = process.env.EMAIL_FROM || process.env.SMTP_FROM_EMAIL || process.env.EMAIL_USER || process.env.SMTP_USER || 'noreply@skillsync.com';

      const mailOptions = {
        from,
        to,
        subject,
        html,
        text: text || html.replace(/<[^>]*>/g, '')
      };

      const info = await this.transporter.sendMail(mailOptions);

      return {
        success: true,
        messageId: info.messageId,
        error: null
      };
    } catch (error) {
      console.error('Nodemailer error:', error.message);
      return {
        success: false,
        messageId: null,
        error: error.message
      };
    }
  }
}

module.exports = new NodemailerProvider();
module.exports.NodemailerProvider = NodemailerProvider;
module.exports.smtpOptions = smtpOptions;
