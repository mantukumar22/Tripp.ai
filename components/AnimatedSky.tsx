'use client';

import React from 'react';

interface AnimatedSkyProps {
  variant?: 'daylight' | 'mist';
  className?: string;
}

function BirdSilhouette({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 22"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M2 15C9 4 17 4 24 14C31 4 39 4 46 15"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-bird-flap"
      />
    </svg>
  );
}

function CloudShape({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 84"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M46 72h148c19.9 0 36-14.3 36-32 0-16.5-14-30.1-31.9-31.8C191.6 3.3 176 0 159 0c-22.4 0-41.8 11.7-50.5 28.6C101.7 23.8 93.2 21 84 21c-20.9 0-38.2 14.5-41.2 33.4C24.2 55.6 10 62.6 10 72h36z" />
    </svg>
  );
}

export function AnimatedSky({
  variant = 'daylight',
  className = '',
}: AnimatedSkyProps) {
  const cloudColor =
    variant === 'mist'
      ? 'text-white/15 dark:text-emerald-100/10'
      : 'text-white/55 dark:text-slate-200/15';
  const birdColor =
    variant === 'mist'
      ? 'text-[#F4F1EA]/70'
      : 'text-[#1D3A2A]/75 dark:text-[#E5ECE6]/80';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* Moving Clouds */}
      <div className="absolute top-[6%] left-0 w-full">
        <div
          className="animate-cloud-slow w-56 sm:w-80"
          style={{ animationDelay: '-18s' }}
        >
          <CloudShape className={`w-full h-auto blur-[1px] ${cloudColor}`} />
        </div>
      </div>

      <div className="absolute top-[15%] left-0 w-full">
        <div
          className="animate-cloud-med w-44 sm:w-64"
          style={{ animationDelay: '-32s' }}
        >
          <CloudShape className={`w-full h-auto blur-[1.5px] ${cloudColor}`} />
        </div>
      </div>

      <div className="absolute top-[3%] left-0 w-full">
        <div
          className="animate-cloud-slow w-64 sm:w-96"
          style={{ animationDelay: '-48s' }}
        >
          <CloudShape className={`w-full h-auto blur-[2px] ${cloudColor}`} />
        </div>
      </div>

      {/* Flying Birds Flock 1 */}
      <div
        className={`animate-bird-glide-1 absolute top-[12%] left-0 flex items-center gap-3 ${birdColor}`}
      >
        <BirdSilhouette className="w-7 h-3.5" />
        <BirdSilhouette className="w-5 h-2.5 translate-y-2.5 opacity-80" />
        <BirdSilhouette className="w-4 h-2 -translate-y-1.5 opacity-65" />
      </div>

      {/* Flying Birds Flock 2 */}
      <div
        className={`animate-bird-glide-2 absolute top-[21%] left-0 flex items-center gap-2.5 ${birdColor}`}
      >
        <BirdSilhouette className="w-6 h-3" />
        <BirdSilhouette className="w-4.5 h-2.5 translate-y-2 opacity-75" />
      </div>

      {/* Flying Birds Flock 3 */}
      <div
        className={`animate-bird-glide-3 absolute top-[8%] left-0 flex items-center gap-2 ${birdColor}`}
      >
        <BirdSilhouette className="w-5 h-2.5 opacity-80" />
        <BirdSilhouette className="w-3.5 h-2 translate-y-1.5 opacity-60" />
      </div>
    </div>
  );
}

export default AnimatedSky;
