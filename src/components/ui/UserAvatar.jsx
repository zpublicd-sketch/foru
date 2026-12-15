import React, { useEffect, useState } from 'react';

/**
 * Renders a user's avatar image with `no-referrer` (for Google OAuth URLs)
 * and automatically falls back to a branded initial badge if loading fails.
 */
export function UserAvatar({
  src,
  name = '',
  alt,
  sizeClass = 'w-10 h-10',
  roundedClass = 'rounded-full',
  textClass = 'text-xs font-bold',
  imgClassName = 'border border-white/15',
  fallbackClassName = '',
}) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  const initial = (String(name || '').trim()[0] || 'L').toUpperCase();

  if (src && !broken) {
    return (
      <img
        src={src}
        alt={alt || name || 'Profile'}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className={`${sizeClass} ${roundedClass} object-cover shrink-0 ${imgClassName}`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} ${roundedClass} bg-loop-gradient text-white font-display flex items-center justify-center shrink-0 select-none ${textClass} ${fallbackClassName}`}
    >
      {initial}
    </span>
  );
}
