import { useState, useEffect } from 'react';
import { startBIETVerification, verifyBIETOTP, getBIETVerificationStatus } from '../api/bietVerification';
import { fetchMe } from '../api/auth';
import { useAuthStore } from '../store/authStore';
import { notifySuccess, notifyError } from '../utils/toast';
import { parseBIETUSN, formatYearLabel } from '../utils/bietUsn';
import BIETProfileForm from './BIETProfileForm';
import { Check, AlertCircle, ShieldCheck, Mail } from 'lucide-react';

export default function BIETVerificationSection({ onStatusChange }) {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [status, setStatus] = useState('none');
  const [emailVerified, setEmailVerified] = useState(false);
  const [usn, setUsn] = useState('');
  const [accountEmail, setAccountEmail] = useState(user?.email || '');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verificationData, setVerificationData] = useState(null);

  useEffect(() => {
    if (user?.email) {
      setAccountEmail(user.email);
    }
  }, [user?.email]);

  useEffect(() => {
    loadStatus();
  }, []);

  async function refreshUserAndStatus() {
    await loadStatus();
    try {
      const meRes = await fetchMe();
      if (meRes?.user) {
        setUser(meRes.user);
      }
    } catch (err) {
      console.error('Failed to refresh user after BIET verification:', err);
    }
  }

  async function loadStatus() {
    try {
      const data = await getBIETVerificationStatus();
      setStatus(data.status || 'none');
      setEmailVerified(data.emailVerified || false);
      setVerificationData(data);

      if (data.accountEmail) {
        setAccountEmail(data.accountEmail);
      }
      if ((data.status === 'pending' || data.status === 'verified') && data.usn) {
        setUsn(data.usn);
      }
      if (onStatusChange) {
        onStatusChange(data);
      }
    } catch (err) {
      console.error('Failed to load BIET verification status:', err);
    }
  }

  const parsedUsnPreview = usn.trim() ? parseBIETUSN(usn) : null;
  const targetEmail = accountEmail || user?.email || '';

  async function handleSendOTP() {
    const parsed = parseBIETUSN(usn);
    if (!parsed.valid) {
      notifyError(parsed.error);
      return;
    }

    if (!targetEmail) {
      notifyError('You must be logged in with a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const result = await startBIETVerification({
        usn: parsed.usn,
        email: targetEmail
      });

      if (result.success) {
        notifySuccess(result.message || `OTP sent to ${targetEmail}`);
        setUsn(parsed.usn);
        setOtpSent(true);
        setStatus('pending');
      }
    } catch (err) {
      console.error(err);
      notifyError(err.message || 'Failed to send verification code');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOTP() {
    if (!otp.trim() || otp.trim().length !== 6) {
      notifyError('Please enter the 6-digit verification code');
      return;
    }

    setLoading(true);
    try {
      const result = await verifyBIETOTP({ otp: otp.trim() });

      if (result.success) {
        notifySuccess(result.message || 'BIET USN verification successful!');
        setStatus('verified');
        setEmailVerified(true);
        setOtpSent(false);
        setOtp('');
        await refreshUserAndStatus();
      }
    } catch (err) {
      console.error(err);
      notifyError(err.message || 'Invalid or expired verification code');
    } finally {
      setLoading(false);
    }
  }

  if (status === 'verified') {
    const isExpired = verificationData?.isExpired ||
      (verificationData?.expiresAt && new Date() > new Date(verificationData.expiresAt));

    if (isExpired) {
      return (
        <div className="bg-orange-50 border border-orange-200 rounded-lg p-6">
          <div className="flex items-start space-x-3">
            <AlertCircle className="w-6 h-6 text-orange-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-lg font-semibold text-orange-900">BIET Verification Expired</h3>
              <p className="text-sm text-orange-700 mt-1">
                Your BIET verification expired on {new Date(verificationData.expiresAt).toLocaleDateString()}.
                Please re-verify your USN to maintain your badge.
              </p>
              <button
                onClick={() => {
                  setStatus('none');
                  setOtpSent(false);
                  setOtp('');
                  setEmailVerified(false);
                }}
                className="mt-4 px-4 py-2 bg-orange-600 text-white text-sm font-medium rounded-lg hover:bg-orange-700 transition"
              >
                Re-verify Now
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-green-50 border border-green-200 rounded-lg p-6">
        <div className="flex items-start space-x-3">
          <Check className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
          <div className="w-full">
            <h3 className="text-lg font-semibold text-green-900">BIET Verified</h3>
            <p className="text-sm text-green-700 mt-1">
              USN <strong className="font-mono">{verificationData?.usn || verificationData?.bietProfile?.usn}</strong> and email{' '}
              <strong>{verificationData?.email || targetEmail}</strong> are verified.
            </p>
            {verificationData?.expiresAt && (
              <p className="text-xs text-green-600 mt-2 mb-4">
                Valid until: {new Date(verificationData.expiresAt).toLocaleDateString()}
              </p>
            )}

            <div className="bg-white/60 p-4 rounded-lg border border-green-100 mt-2">
              <BIETProfileForm
                initialData={verificationData?.bietProfile}
                onUpdate={refreshUserAndStatus}
              />
            </div>

            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  setStatus('none');
                  setEmailVerified(false);
                  setOtp('');
                  setOtpSent(false);
                }}
                className="text-xs text-green-700 hover:text-green-900 underline opacity-70 hover:opacity-100"
              >
                Update / Re-verify USN
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'rejected') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6">
        <div className="flex items-start space-x-3">
          <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="text-lg font-semibold text-red-900">Verification Rejected</h3>
            <p className="text-sm text-red-700 mt-1">
              Your verification request was rejected. Please try again with your valid BIET USN and logged-in email.
            </p>
            {verificationData?.notes && (
              <p className="text-sm text-red-600 mt-2 bg-red-100 p-2 rounded">
                <strong>Note:</strong> {verificationData.notes}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setStatus('none');
                setOtpSent(false);
                setOtp('');
              }}
              className="mt-4 text-sm text-red-700 hover:text-red-900 font-medium"
            >
              Start New Verification
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-6">
      <div className="flex items-start gap-3">
        <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-gray-900">BIET Verification (USN)</h3>
          <p className="text-sm text-gray-600 mt-1">
            BIET does not issue separate college email addresses. Verify your BIET Davangere student status using your{' '}
            <strong>USN</strong> and a verification code sent to your <strong>logged-in valid email</strong>.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {/* Logged-in Valid Email (Locked) */}
        <div>
          <label htmlFor="bietLoggedInEmail" className="block text-sm font-medium text-gray-700 mb-1">
            Logged-in Email (OTP Destination)
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
              <Mail className="w-4 h-4" />
            </div>
            <input
              id="bietLoggedInEmail"
              type="email"
              value={targetEmail}
              readOnly
              disabled
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-700 cursor-not-allowed"
            />
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Codes are sent only to your logged-in valid email address (no temporary/disposable emails allowed).
          </p>
        </div>

        {/* BIET USN */}
        <div>
          <label htmlFor="bietUsn" className="block text-sm font-medium text-gray-700 mb-1">
            BIET USN <span className="text-red-500">*</span>
          </label>
          <input
            id="bietUsn"
            type="text"
            value={usn}
            onChange={(e) => setUsn(e.target.value.toUpperCase().replace(/\s+/g, ''))}
            placeholder="4BD23CS001"
            maxLength={12}
            disabled={status === 'pending'}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg font-mono uppercase tracking-wider focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
          />
          {parsedUsnPreview ? (
            parsedUsnPreview.valid ? (
              <p className="text-xs text-green-700 mt-1.5 font-medium">
                Detected: {parsedUsnPreview.branch} • {formatYearLabel(parsedUsnPreview.year)}
                {parsedUsnPreview.isLateralEntry ? ' (Lateral Entry)' : ''}
              </p>
            ) : (
              <p className="text-xs text-amber-700 mt-1.5">{parsedUsnPreview.error}</p>
            )
          ) : (
            <p className="text-xs text-gray-500 mt-1">
              Enter your 10-character BIET Davangere VTU USN (e.g., <span className="font-mono">4BD23CS001</span>)
            </p>
          )}
        </div>

        {/* Send OTP Button */}
        {!otpSent && status !== 'pending' && (
          <button
            type="button"
            onClick={handleSendOTP}
            disabled={loading || !parsedUsnPreview?.valid || !targetEmail}
            className="w-full bg-blue-600 text-white py-2.5 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
          >
            {loading ? 'Sending...' : 'Send Verification Code'}
          </button>
        )}

        {/* OTP Input */}
        {(otpSent || (status === 'pending' && !emailVerified)) && (
          <div className="border-t border-gray-200 pt-6 space-y-4">
            <div>
              <label htmlFor="bietOtp" className="block text-sm font-medium text-gray-700 mb-2">
                Enter Verification Code <span className="text-red-500">*</span>
              </label>
              <input
                id="bietOtp"
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                maxLength={6}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center text-2xl tracking-widest font-mono"
              />
              <p className="text-xs text-gray-500 mt-1 text-center">
                Check <strong>{targetEmail}</strong> for the 6-digit code for USN <span className="font-mono">{usn}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleVerifyOTP}
              disabled={loading || otp.length !== 6}
              className="w-full bg-green-600 text-white py-2.5 rounded-lg font-medium hover:bg-green-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              {loading ? 'Verifying...' : 'Verify BIET USN'}
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleSendOTP}
                disabled={loading}
                className="text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                Resend Code
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatus('none');
                  setOtpSent(false);
                  setOtp('');
                }}
                className="text-sm text-gray-500 hover:text-gray-700 font-medium"
              >
                Change USN
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
