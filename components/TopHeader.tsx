'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, LogOut, Moon, Sun, Share2, Lock } from 'lucide-react';
import { useTheme } from './ThemeProvider';
import { useFirebaseAuth } from './FirebaseProvider';

interface TopHeaderProps {
  title?: string;
  backHref?: string;
  isClosed?: boolean;
  onShareClick?: () => void;
  activeTab?: 'route' | 'expenses' | 'balances' | 'summary';
  onTabChange?: (tab: 'route' | 'expenses' | 'balances' | 'summary') => void;
}

export function TopHeader({
  title,
  backHref,
  isClosed,
  onShareClick,
  activeTab,
  onTabChange,
}: TopHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { user, signInWithGoogle, logOut } = useFirebaseAuth();

  const tabs: Array<{ id: 'route' | 'expenses' | 'balances' | 'summary'; label: string }> = [
    { id: 'route', label: 'Route' },
    { id: 'expenses', label: 'Expenses' },
    { id: 'balances', label: 'Balances' },
    { id: 'summary', label: 'Summary' },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-[#090D16]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Brand or Back + Trip Title */}
        <div className="flex items-center gap-2 min-w-0">
          {backHref ? (
            <Link
              href={backHref}
              aria-label="Back to trips"
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
          ) : null}
          {title ? (
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-slate-100 truncate">
                {title}
              </span>
              {isClosed ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  Read-only
                </span>
              ) : null}
            </div>
          ) : (
            <Link
              href="/"
              className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              TripSplit
            </Link>
          )}
        </div>

        {/* Zone 2: Desktop Workspace Tabs (only inside a trip) */}
        {activeTab && onTabChange ? (
          <nav
            aria-label="Trip sections"
            className="hidden lg:flex items-center gap-6"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`min-h-[44px] px-1 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    isActive
                      ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        ) : null}

        {/* Zone 3: Actions (Theme toggle + Share/Sign-in/Sign-out) */}
        <div className="flex items-center gap-2 shrink-0">
          {onShareClick ? (
            <button
              type="button"
              onClick={onShareClick}
              aria-label="Invite travelers"
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-sm font-medium rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Share2 className="w-4 h-4" />
              <span className="hidden sm:inline">Invite</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-5 h-5" />
            ) : (
              <Moon className="w-5 h-5" />
            )}
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => void logOut()}
              aria-label="Sign out"
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="min-h-[44px] px-4 inline-flex items-center justify-center text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
