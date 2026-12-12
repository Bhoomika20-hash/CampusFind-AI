import React, { useState } from 'react';
import { Lock, Mail, UserCheck } from 'lucide-react';
import { apiFetch, setSessionToken } from '../lib/api.ts';
import { signInWithGoogle } from '../lib/firebase.ts';
import type { Language, UserProfile } from '../types.ts';

interface AuthPagesProps {
  mode: 'login' | 'register';
  lang: Language;
  onSuccess: (user: UserProfile) => void;
  onNavigate: (path: string) => void;
}

export const AuthPages: React.FC<AuthPagesProps> = ({ mode, lang, onSuccess, onNavigate }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [phone, setPhone] = useState('');
  const [requestedRole, setRequestedRole] = useState<'student' | 'staff'>('student');
  const [preferredLang, setPreferredLang] = useState<Language>(lang);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setSessionToken(res.token);
        onSuccess(res.user);
      } else {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            fullName,
            studentId,
            department,
            phone,
            preferredLang,
            requestedRole,
          }),
        });
        setSessionToken(res.token);
        onSuccess(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      setSessionToken(null);
      const res = await fetch('/api/auth/firebase-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google sign-in sync failed.');
      onSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="bg-white border border-[#E5E7F2] rounded-xl p-7 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-[#172033]">
            {mode === 'login'
              ? lang === 'ta' ? 'CampusFind உள்நுழைவு' : 'Sign in to CampusFind'
              : lang === 'ta' ? 'மாணவர் / பணியாளர் பதிவு' : 'Create CampusFind Account'}
          </h1>
          <p className="text-sm text-[#4F5D75]">
            {mode === 'login'
              ? 'Access your lost and found reports, smart matches, and handover codes.'
              : 'Register with your campus email or sign in immediately with Google.'}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-lg border border-[#D8DCF0] bg-[#F7F7FF] hover:bg-white hover:border-[#6C5CE7] text-sm font-semibold text-[#172033] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          <UserCheck className="w-4 h-4 text-[#6C5CE7]" />
          <span>Continue with Google Campus Sign-In</span>
        </button>

        <div className="flex items-center gap-3 text-xs text-[#9AA4B8]">
          <div className="h-px bg-[#E5E7F2] flex-1" />
          <span>or use email & password</span>
          <div className="h-px bg-[#E5E7F2] flex-1" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[#172033] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Kavya Subramanian"
                  className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172033] mb-1">Roll / Student ID</label>
                  <input
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="e.g. 22CS108"
                    className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172033] mb-1">Department</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172033] mb-1">Account Role</label>
                  <select
                    value={requestedRole}
                    onChange={(e) => setRequestedRole(e.target.value as 'student' | 'staff')}
                    className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 bg-white"
                  >
                    <option value="student">Student</option>
                    <option value="staff">Campus Staff / Security</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172033] mb-1">Preferred Language</label>
                  <select
                    value={preferredLang}
                    onChange={(e) => setPreferredLang(e.target.value as Language)}
                    className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 bg-white"
                  >
                    <option value="en">English</option>
                    <option value="ta">தமிழ் (Tamil)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172033] mb-1">
                  Private Contact Number (Never Public)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Optional · restricted to staff verification"
                  className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#172033] mb-1">Campus Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#9AA4B8] absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@college.edu"
                className="w-full text-sm border border-[#D8DCF0] rounded-lg pl-9 pr-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172033] mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#9AA4B8] absolute left-3 top-3" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full text-sm border border-[#D8DCF0] rounded-lg pl-9 pr-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#6C5CE7] hover:bg-[#5B4BD6] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="text-xs text-center text-[#4F5D75] pt-2 border-t border-[#EEF0FA]">
          {mode === 'login' ? (
            <>
              New to CampusFind?{' '}
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="font-semibold text-[#6C5CE7] hover:underline cursor-pointer"
              >
                Register Student Account
              </button>
            </>
          ) : (
            <>
              Already registered?{' '}
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="font-semibold text-[#6C5CE7] hover:underline cursor-pointer"
              >
                Sign In
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
