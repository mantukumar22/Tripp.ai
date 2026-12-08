'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Compass, Lock, LogOut, Moon, Share2, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider';
import { useFirebaseAuth } from './FirebaseProvider';

interface TopHeaderProps {
  title?: string;
  backHref?: string;
  isClosed?: boolean;
  onShareClick?: () => void;
  activeTab?: 'route' | 'expenses' | 'balances' | 'summary';
  onTabChange?: (tab: 'route' | 'expenses' | 'balances' | 'summary') => void;
  showLandingNav?: boolean;
}

export function TopHeader({
  title,
  backHref,
  isClosed,
  onShareClick,
  activeTab,
  onTabChange,
  showLandingNav = false,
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
    <header className="sticky top-0 z-30 h-14 bg-[#F7F5EF]/90 dark:bg-[#0B1410]/90 backdrop-blur-md border-b border-[#E4DFD3] dark:border-[#1E3429]">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
        {/* Zone 1: Wordmark or Trip Back + Title */}
        <div className="flex items-center gap-2 min-w-0">
          {backHref ? (
            <Link
              href={backHref}
              aria-label="Back to trips"
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-[#1D3A2A] dark:text-[#D8E6DD] hover:bg-[#EAE5D9] dark:hover:bg-[#162920] transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
          ) : null}

          {title ? (
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display font-bold text-base sm:text-lg text-[#18291F] dark:text-[#F4F1EA] truncate">
                {title}
              </span>
              {isClosed ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#5B6B60] dark:text-[#9BB0A2] whitespace-nowrap shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  Read-only
                </span>
              ) : null}
            </div>
          ) : (
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-display font-bold text-lg tracking-tight text-[#1D3A2A] dark:text-[#F4F1EA] whitespace-nowrap shrink-0"
            >
              <Compass className="w-5 h-5 text-[#2E6245] dark:text-[#66B987]" />
              TripSplit
            </Link>
          )}
        </div>

        {/* Zone 2: Nav Links (Landing or Desktop Workspace Tabs) */}
        {activeTab && onTabChange ? (
          <nav
            aria-label="Trip sections"
            className="hidden lg:flex items-center gap-7"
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
                      ? 'border-[#1D3A2A] dark:border-[#66B987] text-[#1D3A2A] dark:text-[#F4F1EA]'
                      : 'border-transparent text-[#5B6B60] dark:text-[#9BB0A2] hover:text-[#18291F] dark:hover:text-[#F4F1EA]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        ) : showLandingNav ? (
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#47594D] dark:text-[#B5C6BA]"
          >
            <a
              href="#destinations"
              className="hover:text-[#1D3A2A] dark:hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Destinations
            </a>
            <a
              href="#features"
              className="hover:text-[#1D3A2A] dark:hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#impact"
              className="hover:text-[#1D3A2A] dark:hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Settlement Math
            </a>
            <a
              href="#get-started"
              className="hover:text-[#1D3A2A] dark:hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Start Planning
            </a>
          </nav>
        ) : null}

        {/* Zone 3: Primary Action + Theme Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          {onShareClick ? (
            <button
              type="button"
              onClick={onShareClick}
              aria-label="Invite travelers"
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-sm font-medium rounded-xl text-[#1D3A2A] dark:text-[#D8E6DD] hover:bg-[#EAE5D9] dark:hover:bg-[#162920] transition-colors whitespace-nowrap shrink-0"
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
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#47594D] dark:text-[#B5C6BA] hover:bg-[#EAE5D9] dark:hover:bg-[#162920] transition-colors shrink-0"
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
              className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 text-sm font-medium rounded-xl text-[#47594D] dark:text-[#B5C6BA] hover:bg-[#EAE5D9] dark:hover:bg-[#162920] transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="min-h-[44px] px-5 inline-flex items-center justify-center text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors whitespace-nowrap shrink-0"
            >
              Plan Your Trip →
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
