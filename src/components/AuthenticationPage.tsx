import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { SignUpCarousel } from './SignUpCarousel';
import { SignUpForm } from './SignUpForm';
import { SignInForm } from './SignInForm';
import { ChuseLogo } from './ui/ChuseLogo';
import { UserProfile } from '../types';
import { SAMSUNG_EASE } from '../lib/motion';

export function AuthenticationPage({ setUser }: { setUser: (user: UserProfile | null) => void }) {
  const [showSignIn, setShowSignIn] = useState(true);

  const toggleForm = () => {
    setShowSignIn((prev) => !prev);
  };

  return (
    <div className="w-full min-h-dvh bg-[var(--surface)] text-[var(--text-primary)] lg:grid lg:grid-cols-2 overflow-x-clip font-sans pt-safe pb-safe px-safe">
      {/* Desktop Left Panel: Interactive 3D Perspective Stage */}
      <div className="hidden lg:block lg:h-dvh lg:sticky lg:top-0 bg-[var(--surface)]">
        <SignUpCarousel />
      </div>

      {/* Right / Main Form Panel */}
      <div className="w-full min-h-dvh lg:min-h-0 flex flex-col justify-start sm:justify-center items-center px-4 py-5 sm:px-8 sm:py-10 lg:px-12">
        {/* Mobile & Tablet Compact Apple Smoked Black Glass Brand Header */}
        <div className="lg:hidden w-full max-w-[440px] mb-5">
          <div className="apple-black-glass rounded-2xl overflow-hidden p-4 flex items-center gap-3.5">
            <ChuseLogo size="md" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white leading-tight">
                Compare 7 SA supermarkets
              </p>
              <p className="text-xs text-[#A3A3A3] mt-0.5">
                Sync baskets, lists, and loyalty cards
              </p>
            </div>
          </div>
        </div>

        {/* Elevated Auth Card with 3D Perspective Form Transitions */}
        <div className="w-full max-w-[440px] rounded-3xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-6 sm:p-8 shadow-[0_12px_36px_-16px_rgba(17,24,39,0.08)] dark:shadow-[0_16px_42px_-16px_rgba(0,0,0,0.55)]">
          {/* Spring-Animated Segmented Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="relative grid grid-cols-2 p-1 rounded-2xl bg-[var(--surface-muted)] mb-6"
          >
            {[
              { id: 'signin', label: 'Sign in', active: showSignIn, onClick: () => setShowSignIn(true) },
              {
                id: 'signup',
                label: 'Create account',
                active: !showSignIn,
                onClick: () => setShowSignIn(false),
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.active}
                onClick={tab.onClick}
                className={`relative z-10 min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  tab.active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.active && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 -z-10 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] shadow-2xs"
                  />
                )}
                {tab.label}
              </button>
            ))}
          </div>

          {/* 3D Perspective Form Transition */}
          <div style={{ perspective: '1100px' }}>
            <AnimatePresence mode="wait" initial={false}>
              {showSignIn ? (
                <motion.div
                  key="auth-signin-view"
                  initial={{ opacity: 0, rotateY: -8, y: 8 }}
                  animate={{ opacity: 1, rotateY: 0, y: 0 }}
                  exit={{ opacity: 0, rotateY: 8, y: -6 }}
                  transition={{ duration: 0.26, ease: SAMSUNG_EASE }}
                >
                  <SignInForm onToggleForm={toggleForm} setUser={setUser} />
                </motion.div>
              ) : (
                <motion.div
                  key="auth-signup-view"
                  initial={{ opacity: 0, rotateY: 8, y: 8 }}
                  animate={{ opacity: 1, rotateY: 0, y: 0 }}
                  exit={{ opacity: 0, rotateY: -8, y: -6 }}
                  transition={{ duration: 0.26, ease: SAMSUNG_EASE }}
                >
                  <SignUpForm onToggleForm={toggleForm} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
