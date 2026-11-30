import { useState } from 'react';
import { SignUpCarousel } from './SignUpCarousel';
import { SignUpForm } from './SignUpForm';
import { SignInForm } from './SignInForm';
import { UserProfile } from '../types';

export function AuthenticationPage({ setUser }: { setUser: (user: UserProfile | null) => void }) {
  const [showSignIn, setShowSignIn] = useState(true);

  const toggleForm = () => {
    setShowSignIn((prev) => !prev);
  };

  return (
    <div className="w-full min-h-dvh bg-[#F8FAFC] lg:bg-white lg:grid lg:grid-cols-2 overflow-x-clip font-sans pt-safe pb-safe px-safe">
      {/* Desktop Left Panel: Inset Photo Slideshow (seamless white canvas matching right panel) */}
      <div className="hidden lg:block lg:h-dvh lg:sticky lg:top-0 bg-white">
        <SignUpCarousel />
      </div>

      {/* Right / Main Form Panel — consistent top anchor on desktop so tablist never jumps */}
      <div className="w-full min-h-dvh lg:min-h-0 flex flex-col justify-start sm:justify-center lg:justify-start items-center px-5 py-5 sm:px-8 sm:py-10 lg:px-12 lg:pt-16 lg:pb-10">
        {/* Mobile Slim Visual Banner (< 640px) — padded cleanly inside px-5 */}
        <div className="sm:hidden w-full max-w-[400px] mb-5">
          <div className="relative h-[104px] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 flex items-end p-4 shadow-2xs">
            <img
              src="https://images.unsplash.com/photo-1542838132-92c53300491e?w=800&auto=format&fit=crop&q=80"
              alt="Fresh groceries"
              className="absolute inset-0 w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/15" />
            <div className="relative z-10">
              <span className="text-2xl font-black font-display lowercase tracking-tight text-white leading-none block">
                chuse<span className="text-[#FFE600] text-3xl font-black">.</span>
              </span>
              <p className="text-xs text-white/90 mt-1 font-medium">
                Compare everyday groceries across 7 SA supermarkets
              </p>
            </div>
          </div>
        </div>

        {/* Tablet Compact Brand Lockup (640px – 1023px) */}
        <div className="hidden sm:flex lg:hidden items-center justify-center mb-5">
          <span className="text-3xl font-black font-display lowercase tracking-tight text-slate-950 leading-none">
            chuse<span className="text-[#FFE600] text-4xl font-black">.</span>
          </span>
        </div>

        {/* Centered Form Card (Clean white card on tablet, flush airy container on mobile & desktop) */}
        <div className="w-full max-w-[400px] sm:max-w-[440px] lg:max-w-[400px] sm:bg-white lg:bg-transparent sm:border sm:border-slate-200 lg:border-0 sm:rounded-3xl sm:p-8 lg:p-0 sm:shadow-xs lg:shadow-none pb-6 sm:pb-8 lg:pb-0">
          {/* Fixed-Position Segmented Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200/80 mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={showSignIn}
              onClick={() => setShowSignIn(true)}
              className={`min-h-[42px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                showSignIn
                  ? 'bg-white text-slate-950 shadow-2xs border border-slate-200/70'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!showSignIn}
              onClick={() => setShowSignIn(false)}
              className={`min-h-[42px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                !showSignIn
                  ? 'bg-white text-slate-950 shadow-2xs border border-slate-200/70'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Create account
            </button>
          </div>

          {showSignIn ? (
            <SignInForm onToggleForm={toggleForm} setUser={setUser} />
          ) : (
            <SignUpForm onToggleForm={toggleForm} />
          )}
        </div>
      </div>
    </div>
  );
}
