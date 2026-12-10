import React from 'react';
import { AppSection } from '../types/catalog';
import { useCatalog } from '../context/CatalogContext';

interface TopBarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'finder', label: 'Eligibility Finder' },
  { id: 'directory', label: 'Universities' },
  { id: 'studio', label: 'Catalog Studio' },
  { id: 'roadmap', label: 'Roadmap' },
];

export function TopBar({ activeSection, onNavigate }: TopBarProps) {
  const { user, isAdmin, signingIn, signInAsCurator, signOutUser } = useCatalog();

  return (
    <header className="sticky top-0 z-30 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-[#EBE6DF]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('finder')}
          className="font-display text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A]"
        >
          Lanka A/L Path
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] ${
                  isActive
                    ? 'text-[#1C1917] border-[#1E3A8A]'
                    : 'text-[#57534E] border-transparent hover:text-[#1C1917]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => signOutUser()}
              className="px-4 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D6CEBE] rounded-lg hover:bg-[#F4F0E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAdmin ? 'Sign Out (Curator)' : 'Sign Out'}
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => signInAsCurator()}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A8A] rounded-lg hover:bg-[#172E6E] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? 'Signing In…' : 'Curator Sign In'}
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden border-t border-[#EBE6DF] px-4 py-2 flex items-center gap-5 overflow-x-auto text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'text-[#1C1917] border-[#1E3A8A]'
                  : 'text-[#57534E] border-transparent'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
