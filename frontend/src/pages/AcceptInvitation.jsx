import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { invitationApi } from '../services/api.js';
import { 
  Home, 
  UserCheck, 
  AlertCircle, 
  CheckCircle, 
  Mail, 
  MapPin, 
  Shield, 
  ArrowRight,
  LogIn
} from 'lucide-react';

export default function AcceptInvitation() {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token') || '';
  const [token, setToken] = useState(tokenFromUrl);
  
  const [details, setDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const { user, refreshHouseholds, selectHousehold } = useAuth();
  const navigate = useNavigate();

  const parseToken = (raw) => {
    if (!raw) return '';
    const trimmed = raw.trim();
    if (trimmed.includes('token=')) {
      const match = trimmed.match(/token=([a-zA-Z0-9_-]+)/);
      if (match) return match[1];
    }
    return trimmed;
  };

  useEffect(() => {
    if (tokenFromUrl) {
      fetchInvitationDetails(tokenFromUrl);
    }
  }, [tokenFromUrl]);

  const fetchInvitationDetails = async (invitationToken) => {
    const cleanToken = parseToken(invitationToken);
    if (!cleanToken) return;
    setError('');
    setLoadingDetails(true);
    try {
      const res = await invitationApi.getDetails(cleanToken);
      if (res.success && res.data) {
        setDetails(res.data);
      }
    } catch (err) {
      setError(err.message || 'Invalid or expired invitation token');
      setDetails(null);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleManualLookup = (e) => {
    e.preventDefault();
    fetchInvitationDetails(token);
  };

  const handleAccept = async () => {
    setError('');
    setAccepting(true);
    try {
      const cleanToken = parseToken(token);
      const res = await invitationApi.accept(cleanToken);
      if (res.success && res.data) {
        setSuccess(`You have successfully joined ${res.data.householdName}!`);
        await refreshHouseholds();
        selectHousehold(res.data.householdId);
        setTimeout(() => {
          navigate('/dashboard');
        }, 1500);
      }
    } catch (err) {
      setError(err.message || 'Failed to accept invitation');
    } finally {
      setAccepting(false);
    }
  };

  const isEmailMatch = user && details && user.email.toLowerCase() === details.invitedEmail.toLowerCase();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
            <Home className="w-6 h-6" />
          </div>
        </div>
        <h2 className="mt-4 text-center text-3xl font-extrabold text-slate-900 tracking-tight">
          Join Household
        </h2>
        <p className="mt-1 text-center text-sm text-slate-600">
          Accept your HomeOps household invitation
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-sm border border-slate-200 rounded-2xl sm:px-10">
          {/* Error Banner */}
          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-red-700 font-medium">{error}</div>
            </div>
          )}

          {/* Success Banner */}
          {success && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-emerald-800 font-medium">{success} Redirecting to dashboard...</div>
            </div>
          )}

          {/* If token not in URL or looking up manually */}
          {!details && !loadingDetails && (
            <form onSubmit={handleManualLookup} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Invitation Token
                </label>
                <input
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste invitation token here"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-xl transition-all"
              >
                Find Invitation
              </button>
            </form>
          )}

          {loadingDetails && (
            <div className="py-12 text-center text-sm text-slate-500">
              <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
              Checking invitation details...
            </div>
          )}

          {/* Invitation Card */}
          {details && !success && (
            <div className="space-y-6">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-center">
                <div className="text-xs uppercase font-bold tracking-wider text-blue-600 mb-1">
                  You've been invited to join
                </div>
                <div className="text-2xl font-bold text-slate-900">{details.householdName}</div>
                {details.householdAddress && (
                  <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{details.householdAddress}</span>
                  </div>
                )}
                <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase bg-blue-100 text-blue-800">
                  <Shield className="w-3.5 h-3.5" />
                  Role: {details.role}
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-600 border-t border-b border-slate-100 py-3">
                <div className="flex justify-between">
                  <span className="text-slate-400">Invited by:</span>
                  <span className="font-semibold text-slate-800">{details.invitedByName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Issued to email:</span>
                  <span className="font-semibold text-slate-800">{details.invitedEmail}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Status:</span>
                  <span className={`font-semibold capitalize ${details.status === 'valid' ? 'text-emerald-600' : 'text-red-600'}`}>
                    {details.status}
                  </span>
                </div>
              </div>

              {/* Authentication check */}
              {!user ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-3">
                  <div className="font-bold flex items-center gap-1.5">
                    <LogIn className="w-4 h-4 text-amber-700" />
                    Authentication Required
                  </div>
                  <p>
                    Please sign in with <strong>{details.invitedEmail}</strong> to accept this invitation.
                  </p>
                  <div className="flex gap-2 pt-1">
                    <Link
                      to={`/login?redirect=/invitations/accept?token=${encodeURIComponent(token)}`}
                      className="flex-1 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-center text-xs transition-colors"
                    >
                      Sign In
                    </Link>
                    <Link
                      to={`/register?redirect=/invitations/accept?token=${encodeURIComponent(token)}`}
                      className="flex-1 py-2 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 font-semibold text-center text-xs transition-colors"
                    >
                      Create Account
                    </Link>
                  </div>
                </div>
              ) : !isEmailMatch ? (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-red-600" />
                    Account Email Mismatch
                  </div>
                  <p>
                    This invitation was sent to <strong>{details.invitedEmail}</strong>, but you are currently logged in as <strong>{user.email}</strong>.
                  </p>
                  <p className="text-slate-600 pt-1">
                    Please log out and sign in with the invited email address.
                  </p>
                </div>
              ) : details.status !== 'valid' ? (
                <div className="p-3 bg-red-50 text-red-700 rounded-lg text-xs font-semibold text-center">
                  This invitation is {details.status} and cannot be accepted.
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleAccept}
                  disabled={accepting}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {accepting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4" />
                      Accept Invitation & Join
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          <div className="mt-6 pt-6 border-t border-slate-100 text-center">
            <Link to="/dashboard" className="text-xs font-semibold text-blue-600 hover:text-blue-500 inline-flex items-center gap-1">
              Back to Dashboard <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
