import React from 'react';
import { useTheme } from '@/providers/ThemeProvider';

export interface SkeletonLoaderProps {
  lines?: number;
  showAnimation?: boolean;
}

/**
 * Skeleton loader for API responses
 * Shows placeholder while waiting for response
 */
export const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({
  lines = 3,
  showAnimation = true
}) => {
  const { isDark } = useTheme();
  
  const skeletonClass = `
    h-4 rounded bg-gradient-to-r 
    ${isDark 
      ? 'from-slate-700 via-slate-600 to-slate-700' 
      : 'from-slate-200 via-slate-100 to-slate-200'}
    ${showAnimation ? 'animate-pulse' : ''}
  `;
  
  return (
    <div className="space-y-3 py-2">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className={skeletonClass}
          style={{
            width: i === lines - 1 ? '80%' : '100%',
            animationDelay: showAnimation ? `${i * 100}ms` : '0ms'
          }}
        />
      ))}
    </div>
  );
};

/**
 * Inline skeleton for short loading states
 */
export const InlineSkeletonLoader: React.FC<{ width?: string }> = ({
  width = 'w-24'
}) => {
  const { isDark } = useTheme();
  
  return (
    <div
      className={`
        h-4 rounded ${width}
        bg-gradient-to-r
        ${isDark 
          ? 'from-slate-700 via-slate-600 to-slate-700' 
          : 'from-slate-200 via-slate-100 to-slate-200'}
        animate-pulse
      `}
    />
  );
};

/**
 * Typing indicator (three dots animation)
 */
export const TypingIndicator: React.FC = () => {
  const { isDark } = useTheme();
  
  return (
    <div className="flex gap-1 items-center">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={`
            w-2 h-2 rounded-full
            ${isDark ? 'bg-slate-400' : 'bg-slate-600'}
            animate-bounce
          `}
          style={{
            animationDelay: `${i * 150}ms`
          }}
        />
      ))}
    </div>
  );
};

/**
 * Full message skeleton with avatar and text
 */
export const MessageSkeletonLoader: React.FC = () => {
  const { isDark } = useTheme();
  
  return (
    <div className="flex gap-3 mb-4">
      {/* Avatar skeleton */}
      <div
        className={`
          w-8 h-8 rounded-full flex-shrink-0
          ${isDark ? 'bg-slate-700' : 'bg-slate-200'}
          animate-pulse
        `}
      />
      
      {/* Message skeleton */}
      <div className="flex-1 space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className={`
              h-4 rounded
              ${isDark 
                ? 'bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700' 
                : 'bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200'}
              animate-pulse
            `}
            style={{
              width: i === 2 ? '60%' : '100%',
              animationDelay: `${i * 100}ms`
            }}
          />
        ))}
      </div>
    </div>
  );
};
