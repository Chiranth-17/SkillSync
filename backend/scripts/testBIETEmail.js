require('dotenv').config();
const { sendBIETVerificationOTP } = require('../services/emailService');

const testData = {
  userName: 'Test BIET Student',
  email: process.env.TEST_EMAIL || 'student@gmail.com',
  usn: '4BD23CS001',
  branch: 'Computer Science & Engineering',
  otp: '123456',
  expiryMinutes: 10
};

console.log('Testing BIET verification OTP email...');
console.log('Sending to:', testData.email, 'for USN:', testData.usn);

sendBIETVerificationOTP(testData)
  .then(result => {
    if (result.success) {
      console.log('✅ Test email sent successfully');
      if (result.skipped) {
        console.log('⚠️  Email was skipped (EMAIL_ENABLED=false)');
      }
    } else {
      console.error('❌ Failed to send test email:', result.error);
    }
    process.exit(result.success ? 0 : 1);
  })
  .catch(err => {
    console.error('❌ Error:', err.message);
    process.exit(1);
  });
