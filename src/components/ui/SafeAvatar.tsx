import React, { useEffect, useRef } from 'react';

const DEFAULT_AVATAR = 'https://api.dicebear.com/7.x/pixel-art/svg?seed=chuse-member';

export function getSafeHttpsAvatarUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return DEFAULT_AVATAR;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    // Fall through
  }
  return DEFAULT_AVATAR;
}

export function isValidatedDataImage(rawUrl: string | undefined | null): rawUrl is string {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(rawUrl.trim());
}

export function SafeAvatar({
  src,
  alt = 'User avatar',
  className = 'w-10 h-10 rounded-full object-cover',
}: {
  src?: string | null;
  alt?: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDataUrl = isValidatedDataImage(src);

  useEffect(() => {
    if (!isDataUrl || !src || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = src;
  }, [isDataUrl, src]);

  if (isDataUrl) {
    return (
      <canvas
        ref={canvasRef}
        width={256}
        height={256}
        aria-label={alt}
        className={className}
      />
    );
  }

  return (
    <img
      src={getSafeHttpsAvatarUrl(src)}
      alt={alt}
      className={className}
    />
  );
}
