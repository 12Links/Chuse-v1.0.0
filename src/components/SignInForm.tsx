import { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { ArrowRight, Mail, Lock, Eye, EyeOff, Loader2, KeyRound } from 'lucide-react';
import { UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';

interface SignInFormProps {
  onToggleForm: () => void;
  setUser?: (user: UserProfile | null) => void;
}

export function SignInForm({ onToggleForm, setUser }: SignInFormProps) {
  const [authMethod, setAuthMethod] = useState<'password' | 'otp'>('otp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const finalizeSession = (user: any, session: any) => {
    const token = session?.access_token || '';
    const meta = user?.user_metadata || {};

    const fallbackProfile: UserProfile = {
      displayName:
        meta.displayName || meta.full_name || user?.email?.split('@')[0] || 'Member',
      email: user?.email || email,
      avatarUrl:
        meta.avatar_url ||
        `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(user?.email || email)}`,
      loyaltyCards: meta.loyaltyCards || {
        checkers: false,
        pnp: false,
        woolworths: false,
        shoprite: false,
        spar: false,
        foodlovers: false,
        boxer: false,
      },
      loyaltyCardDetails: meta.loyaltyCardDetails || {},
      preferredStoreLocation: meta.province || 'Gauteng',
    };

    localStorage.setItem('sa_user_profile', JSON.stringify(fallbackProfile));
    if (token) localStorage.setItem('supabase_token', token);
    if (setUser) setUser(fallbackProfile);
    navigate('/');
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!email || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setIsLoading(true);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: false },
      });
      if (otpError) {
        if (otpError.message?.toLowerCase().includes('signups not allowed')) {
          throw new Error('No account found with this email. Switch to "Create account" first.');
        }
        throw otpError;
      }
      setOtpSent(true);
      setNotice(`We sent a 6-digit verification code to ${email.trim()}.`);
    } catch (err: any) {
      setError(err.message || 'Could not send verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanToken = otpCode.replace(/[^0-9]/g, '');
    if (cleanToken.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setIsLoading(true);
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: cleanToken,
        type: 'email',
      });
      if (verifyError) throw verifyError;
      finalizeSession(data.user, data.session);
    } catch (err: any) {
      setError(err.message || 'Invalid or expired 6-digit code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    if (!email || !password) {
      setError('Please enter both email and password.');
      setIsLoading(false);
      return;
    }

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) throw signInError;
      finalizeSession(data.user, data.session);
    } catch (err: any) {
      if (err.message?.includes('Invalid login credentials') || err.status === 400) {
        setError('Invalid email or password.');
      } else {
        setError(err.message || 'An error occurred during sign-in.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setError('');
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/` },
      });
      if (oauthError) throw oauthError;
    } catch (err: any) {
      setError(err.message || 'Google Authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full font-sans">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-slate-950 tracking-tight font-sans">
          Sign in
        </h1>
        <p className="text-sm text-slate-500 mt-1 leading-relaxed">
          Sync your saved baskets, shopping lists, and loyalty wallet across devices.
        </p>
      </div>

      <div className="space-y-4">
        <Button
          type="button"
          variant="outline"
          disabled={isLoading}
          className="w-full h-12 text-sm font-semibold border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-300 active:scale-[0.99] rounded-xl shadow-2xs transition-all cursor-pointer"
          onClick={handleGoogleSignIn}
        >
          <svg className="w-5 h-5 mr-2.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
          Continue with Google
        </Button>

        <div className="relative py-1">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="px-3 bg-[#F8FAFC] sm:bg-white text-slate-400 font-medium">
              or sign in with email
            </span>
          </div>
        </div>

        {/* Toggle between 6-Digit Email Code and Password */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setAuthMethod('otp');
              setError('');
            }}
            className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              authMethod === 'otp'
                ? 'bg-slate-950 text-[#FFE600] border-slate-950'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            6-digit email code
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMethod('password');
              setOtpSent(false);
              setError('');
            }}
            className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              authMethod === 'password'
                ? 'bg-slate-950 text-[#FFE600] border-slate-950'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Password
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
          >
            {error}
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
            {notice}
          </div>
        )}

        {authMethod === 'otp' ? (
          !otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="signin-otp-email" className="text-xs font-semibold text-slate-700">
                  Email address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <Input
                    id="signin-otp-email"
                    type="email"
                    autoComplete="email"
                    placeholder="thabo@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10 h-12 bg-white border border-slate-200 text-base text-slate-900 placeholder:text-slate-400 rounded-xl focus-visible:ring-2 focus-visible:ring-slate-900/15 focus-visible:border-slate-900"
                    required
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full h-12 bg-slate-950 text-white hover:bg-slate-800 active:scale-[0.99] text-sm font-semibold rounded-xl transition-all cursor-pointer"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Sending 6-digit code...
                  </>
                ) : (
                  <>
                    Send 6-digit code
                    <ArrowRight className="w-4 h-4 ml-1.5" />
                  </>
                )}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="signin-otp-code" className="text-xs font-semibold text-slate-700">
                  6-digit verification code
                </Label>
                <Input
                  id="signin-otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                  className="h-12 bg-white border border-slate-200 text-center font-mono text-xl font-bold tracking-[0.35em] text-slate-900 rounded-xl focus-visible:ring-2 focus-visible:ring-slate-900/15 focus-visible:border-slate-900"
                  required
                />
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                    setNotice('');
                  }}
                  className="h-12 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Change email
                </Button>
                <Button
                  type="submit"
                  className="flex-1 h-12 bg-slate-950 text-white hover:bg-slate-800 text-sm font-semibold rounded-xl cursor-pointer"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4 mr-2" />
                      Verify &amp; sign in
                    </>
                  )}
                </Button>
              </div>
            </form>
          )
        ) : (
          <form onSubmit={handlePasswordSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="signin-email" className="text-xs font-semibold text-slate-700">
                Email address
              </Label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <Input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  placeholder="thabo@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 h-12 bg-white border border-slate-200 text-base text-slate-900 placeholder:text-slate-400 rounded-xl focus-visible:ring-2 focus-visible:ring-slate-900/15 focus-visible:border-slate-900"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signin-password" className="text-xs font-semibold text-slate-700">
                Password
              </Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <Input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-12 h-12 bg-white border border-slate-200 text-base text-slate-900 placeholder:text-slate-400 rounded-xl focus-visible:ring-2 focus-visible:ring-slate-900/15 focus-visible:border-slate-900"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-12 bg-slate-950 text-white hover:bg-slate-800 active:scale-[0.99] text-sm font-semibold rounded-xl transition-all cursor-pointer mt-1"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </>
              )}
            </Button>
          </form>
        )}
      </div>

      <div className="mt-6 pt-5 border-t border-slate-200/80 space-y-3 text-center">
        <p className="text-sm text-slate-500">
          Don't have an account?{' '}
          <button
            type="button"
            onClick={onToggleForm}
            className="text-slate-950 font-semibold hover:underline cursor-pointer"
          >
            Create account
          </button>
        </p>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="w-full min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-950 hover:bg-slate-100 active:bg-slate-200/70 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
        >
          <span>Just browsing? Continue to catalog</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
