import { useState } from 'react';
import { SignUpCarousel } from './SignUpCarousel';
import { SignUpForm } from './SignUpForm';
import { SignInForm } from './SignInForm';
import { UserProfile } from '../types';

export function AuthenticationPage({ setUser }: { setUser: (user: UserProfile | null) => void }) {
  const [showSignIn, setShowSignIn] = useState(true);

  const toggleForm = () => {
    setShowSignIn(!showSignIn);
  };

  return (
    <div className="w-full min-h-dvh flex pt-safe pb-safe px-safe bg-background overflow-x-clip">
      <div className="w-1/2 min-h-dvh hidden md:block">
        <SignUpCarousel />
      </div>
      <div className="w-full md:w-1/2 min-h-dvh flex items-center justify-center p-4 bg-background">
        {showSignIn ? (
          <SignInForm onToggleForm={toggleForm} setUser={setUser} />
        ) : (
          <SignUpForm onToggleForm={toggleForm} />
        )}
      </div>
    </div>
  );
}
