const nodemailer = require('nodemailer');

class NodemailerProvider {
  constructor() {
    this.transporter = null;
    this.initTransporter();
  }

  initTransporter() {
    try {
      const host = process.env.EMAIL_HOST || process.env.SMTP_HOST || 'smtp.gmail.com';
      const port = parseInt(process.env.EMAIL_PORT || process.env.SMTP_PORT || '587', 10);
      const user = process.env.EMAIL_USER || process.env.SMTP_USER;
      const pass = process.env.EMAIL_PASSWORD || process.env.EMAIL_PASS || process.env.SMTP_PASS;

      if (!user || !pass) {
        console.warn('Nodemailer: EMAIL_USER/SMTP_USER or EMAIL_PASS/SMTP_PASS not configured');
        return;
      }

      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user,
          pass
        }
      });

      console.log('Nodemailer: SMTP transport configured');
    } catch (error) {
      console.error('Nodemailer: Failed to create transport', error.message);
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
