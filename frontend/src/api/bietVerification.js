import { client } from './client';

export async function startBIETVerification(payload) {
  return client.post('/biet-verification/start', payload);
}

export async function verifyBIETOTP(payload) {
  return client.post('/biet-verification/verify-otp', payload);
}

export async function getBIETVerificationStatus() {
  return client.get('/biet-verification/status');
}

export async function updateBIETProfile(payload) {
  return client.patch('/biet-verification/biet-profile', payload);
}
