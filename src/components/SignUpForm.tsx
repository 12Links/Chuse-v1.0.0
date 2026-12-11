import { useState } from 'react';
import { motion } from 'motion/react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Checkbox } from './ui/checkbox';
import {
  ArrowRight,
  ArrowLeft,
  Mail,
  Lock,
  User,
  MapPin,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  KeyRound,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { getCurrentUserProfile, registerUser } from '../lib/api';
import { UserProfile } from '../types';
import { SAMSUNG_EASE } from '../lib/motion';

type FormData = {
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
  province: string;
  agreeToTerms: boolean;
};

const SA_PROVINCES = [
  'Eastern Cape',
  'Free State',
  'Gauteng',
  'KwaZulu-Natal',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape',
  'Western Cape',
];

const STEPS = [
  { id: 1, title: 'Account', description: 'Create your account' },
  { id: 2, title: 'Location', description: 'Where you shop' },
  { id: 3, title: 'Review', description: 'Confirm details' },
];

interface SignUpFormProps {
  onToggleForm: () => void;
}

export function SignUpForm({ onToggleForm }: SignUpFormProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    email: '',
    password: '',
    confirmPassword: '',
    firstName: '',
    lastName: '',
    province: 'Gauteng',
    agreeToTerms: false,
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [awaitingEmailOtp, setAwaitingEmailOtp] = useState(false);
  const [signupOtpCode, setSignupOtpCode] = useState('');
  const navigate = useNavigate();

  const updateFormData = (field: keyof FormData, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleNext = () => {
    if (currentStep < STEPS.length) {
      if (currentStep === 1) {
        if (formData.password !== formData.confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        if (formData.password.length < 6) {
          setError('Password should be at least 6 characters.');
          return;
        }
      }
      setError('');
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) setCurrentStep((prev) => prev - 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.agreeToTerms) {
      setError('You must agree to the terms of service.');
      return;
    }
    setError('');
    setIsLoading(true);

    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            first_name: formData.firstName,
            last_name: formData.lastName,
            displayName: `${formData.firstName} ${formData.lastName}`,
            province: formData.province,
          },
        },
      });

      if (signUpError) {
        throw signUpError;
      }

      const userCred = data.user;
      const session = data.session;
      let userProfile: UserProfile = {
        displayName: `${formData.firstName} ${formData.lastName}`,
        email: userCred?.email || formData.email,
        avatarUrl: `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(userCred?.id || 'chuse-member')}`,
        loyaltyCards: {
          checkers: false,
          pnp: false,
          woolworths: false,
          shoprite: false,
          spar: false,
        },
        preferredStoreLocation: formData.province,
      };

      if (userCred?.id && session?.access_token) {
        try {
          await registerUser(
            userCred.id,
            userProfile.email,
            userProfile.displayName,
            formData.province
          );
          userProfile = await getCurrentUserProfile();
        } catch (apiError) {
          console.warn('Backend registration failed, continuing with local auth:', apiError);
        }
      }
      if (!session) {
        setAwaitingEmailOtp(true);
        setIsLoading(false);
        return;
      }
      navigate('/');
    } catch (err: any) {
      if (
        err.message?.includes('already registered') ||
        err.message?.includes('already in use')
      ) {
        setError('This email is already registered.');
      } else {
        setError(err.message || 'An error occurred during sign-up.');
      }
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanToken = signupOtpCode.replace(/[^0-9]/g, '');
    if (cleanToken.length !== 6) {
      setError('Enter the 6-digit confirmation code sent to your email.');
      return;
    }
    setError('');
    setIsLoading(true);
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: formData.email.trim(),
        token: cleanToken,
        type: 'signup',
      });
      if (verifyError) throw verifyError;
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Invalid or expired 6-digit code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialSignIn = async (_provider: 'google') => {
    setIsLoading(true);
    setError('');

    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/`,
        },
      });
      if (oauthError) throw oauthError;
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Google Authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full font-sans">
      {/* Compact Step Progress Bar */}
      <div className="mb-5">
        <div className="flex items-center justify-between gap-2">
          {STEPS.map((step, index) => {
            const isCompleted = currentStep > step.id;
            const isCurrent = currentStep === step.id;
            return (
              <div key={step.id} className="flex items-center flex-1 last:flex-none">
                <div className="flex items-center gap-1.5">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      isCompleted
                        ? 'bg-[#059669] text-white'
                        : isCurrent
                          ? 'bg-[#111827] dark:bg-[#FFD600] text-[#FFD600] dark:text-[#111827]'
                          : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    {isCompleted ? <CheckCircle2 className="w-3.5 h-3.5" /> : step.id}
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      isCurrent
                        ? 'text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {step.title}
                  </span>
                </div>
                {index < STEPS.length - 1 && (
                  <div className="flex-1 h-px mx-2 bg-[var(--border-subtle)] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isCompleted ? 'bg-[#059669] w-full' : 'w-0'
                      }`}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Animated Step Content */}
      <motion.div
        key={currentStep}
        initial={{ opacity: 0, x: 10 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -10 }}
        transition={{ duration: 0.22, ease: SAMSUNG_EASE }}
      >
        <div className="mb-5">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight font-display">
            {STEPS[currentStep - 1].description}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 tabular-nums">
            Step {currentStep} of {STEPS.length}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-medium"
          >
            {error}
          </div>
        )}

        {awaitingEmailOtp ? (
          <form onSubmit={handleVerifySignupOtp} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[#059669] dark:text-emerald-300 text-xs leading-relaxed">
              We sent a 6-digit confirmation code to <strong>{formData.email}</strong>. Enter it
              below to activate your account.
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="signup-otp" className="text-xs font-semibold text-[var(--text-primary)]">
                6-digit confirmation code
              </Label>
              <Input
                id="signup-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={signupOtpCode}
                onChange={(e) => setSignupOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                className="h-12 bg-[var(--surface)] border border-[var(--border-subtle)] text-center font-mono text-xl font-bold tracking-[0.35em] text-[var(--text-primary)] rounded-xl"
                required
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="ux-btn-accent w-full min-h-[46px] px-5 text-sm cursor-pointer disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying account...</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Verify &amp; finish setup</span>
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {currentStep === 1 && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isLoading}
                  className="w-full h-11 text-sm font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--surface-muted)] active:scale-[0.99] rounded-xl transition-all cursor-pointer"
                  onClick={() => handleSocialSignIn('google')}
                >
                  <svg className="w-4 h-4 mr-2 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  Continue with Google
                </Button>

                <div className="relative py-0.5">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[var(--border-subtle)]" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="px-3 bg-[var(--surface-elevated)] text-[var(--text-secondary)] font-medium">
                      or sign up with email
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-email" className="text-xs font-semibold text-[var(--text-primary)]">
                    Email address
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)] pointer-events-none" />
                    <Input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      placeholder="thabo@gmail.com"
                      value={formData.email}
                      onChange={(e) => updateFormData('email', e.target.value)}
                      className="pl-10 h-11 bg-[var(--surface)] border border-[var(--border-subtle)] text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] rounded-xl focus-visible:ring-0 focus-visible:border-[#111827] dark:focus-visible:border-white"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-password" className="text-xs font-semibold text-[var(--text-primary)]">
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)] pointer-events-none" />
                    <Input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="At least 6 characters"
                      value={formData.password}
                      onChange={(e) => updateFormData('password', e.target.value)}
                      className="pl-10 pr-12 h-11 bg-[var(--surface)] border border-[var(--border-subtle)] text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] rounded-xl focus-visible:ring-0 focus-visible:border-[#111827] dark:focus-visible:border-white"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="signup-confirm-password"
                    className="text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Confirm password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)] pointer-events-none" />
                    <Input
                      id="signup-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Repeat your password"
                      value={formData.confirmPassword}
                      onChange={(e) => updateFormData('confirmPassword', e.target.value)}
                      className="pl-10 pr-12 h-11 bg-[var(--surface)] border border-[var(--border-subtle)] text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] rounded-xl focus-visible:ring-0 focus-visible:border-[#111827] dark:focus-visible:border-white"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </>
            )}

            {currentStep === 2 && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="firstName" className="text-xs font-semibold text-[var(--text-primary)]">
                      First name
                    </Label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)] pointer-events-none" />
                      <Input
                        id="firstName"
                        type="text"
                        autoComplete="given-name"
                        placeholder="Thabo"
                        value={formData.firstName}
                        onChange={(e) => updateFormData('firstName', e.target.value)}
                        className="pl-10 h-11 bg-[var(--surface)] border border-[var(--border-subtle)] text-base sm:text-sm text-[var(--text-primary)] rounded-xl focus-visible:ring-0 focus-visible:border-[#111827] dark:focus-visible:border-white"
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lastName" className="text-xs font-semibold text-[var(--text-primary)]">
                      Last name
                    </Label>
                    <Input
                      id="lastName"
                      type="text"
                      autoComplete="family-name"
                      placeholder="Nkosi"
                      value={formData.lastName}
                      onChange={(e) => updateFormData('lastName', e.target.value)}
                      className="h-11 bg-[var(--surface)] border border-[var(--border-subtle)] text-base sm:text-sm text-[var(--text-primary)] rounded-xl focus-visible:ring-0 focus-visible:border-[#111827] dark:focus-visible:border-white"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="province" className="text-xs font-semibold text-[var(--text-primary)]">
                    Province
                  </Label>
                  <div className="relative">
                    <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)] pointer-events-none z-10" />
                    <select
                      id="province"
                      value={formData.province}
                      onChange={(e) => updateFormData('province', e.target.value)}
                      className="w-full pl-10 pr-10 h-11 bg-[var(--surface)] border border-[var(--border-subtle)] rounded-xl text-base sm:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#111827] dark:focus:border-white appearance-none cursor-pointer"
                      required
                    >
                      <option value="" disabled>
                        Select your province
                      </option>
                      {SA_PROVINCES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                        <path
                          d="M2 4l4 4 4-4"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-[var(--text-secondary)]"
                        />
                      </svg>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Helps show nearby branches and regional specials.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-[var(--text-primary)]">
                    Supermarkets you visit
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    {['Checkers', 'Pick n Pay', 'Woolworths', 'Shoprite'].map((store) => (
                      <label
                        key={store}
                        className="flex items-center gap-2.5 min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] cursor-pointer hover:border-[var(--border-strong)] transition-colors"
                      >
                        <input type="checkbox" className="accent-[#111827] dark:accent-[#FFD600] w-4 h-4" />
                        <span className="text-xs sm:text-sm text-[var(--text-primary)] font-medium">
                          {store}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}

            {currentStep === 3 && (
              <>
                <div className="bg-[var(--surface)] border border-[var(--border-subtle)] rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                  <div className="px-4 py-3">
                    <p className="text-xs font-medium text-[var(--text-secondary)] mb-0.5">Email</p>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {formData.email || '—'}
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-xs font-medium text-[var(--text-secondary)] mb-0.5">Name</p>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {formData.firstName || formData.lastName
                        ? `${formData.firstName} ${formData.lastName}`.trim()
                        : '—'}
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-xs font-medium text-[var(--text-secondary)] mb-0.5">
                      Province
                    </p>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {formData.province || '—'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 pt-1">
                  <Checkbox
                    id="terms"
                    checked={formData.agreeToTerms}
                    onCheckedChange={(checked) =>
                      updateFormData('agreeToTerms', checked as boolean)
                    }
                    className="mt-0.5 data-[state=checked]:bg-[#111827] data-[state=checked]:border-[#111827] dark:data-[state=checked]:bg-[#FFD600] dark:data-[state=checked]:text-[#111827]"
                  />
                  <label
                    htmlFor="terms"
                    className="text-xs text-[var(--text-secondary)] cursor-pointer leading-relaxed"
                  >
                    I agree to the{' '}
                    <a href="#" className="text-[var(--text-primary)] underline font-semibold">
                      Terms of Service
                    </a>{' '}
                    and{' '}
                    <a href="#" className="text-[var(--text-primary)] underline font-semibold">
                      Privacy Policy
                    </a>
                  </label>
                </div>
              </>
            )}

            {/* Navigation Buttons */}
            <div className="flex gap-2.5 pt-2">
              {currentStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBack}
                  className="flex-1 h-11 border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text-primary)] text-sm font-semibold rounded-full cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 mr-1.5" />
                  Back
                </Button>
              )}
              {currentStep < STEPS.length ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="ux-btn-accent flex-1 min-h-[46px] px-5 text-sm cursor-pointer"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  className="ux-btn-accent flex-1 min-h-[46px] px-5 text-sm cursor-pointer disabled:opacity-50"
                  disabled={!formData.agreeToTerms || isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating account...</span>
                    </>
                  ) : (
                    <span>Create account</span>
                  )}
                </button>
              )}
            </div>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] space-y-2.5 text-center">
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Already have an account?{' '}
            <button
              type="button"
              onClick={onToggleForm}
              className="text-[var(--text-primary)] font-semibold hover:underline cursor-pointer"
            >
              Sign in
            </button>
          </p>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full min-h-[40px] px-4 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <span>Just browsing? Continue to catalog</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
