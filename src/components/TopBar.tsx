import React from 'react';
import { AppSection } from '../types/catalog';
import { ThemeToggle } from './ThemeToggle';

interface TopBarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'finder', label: 'Eligibility Finder' },
  { id: 'directory', label: 'Universities' },
  { id: 'about', label: 'About' },
];

export function TopBar({ activeSection, onNavigate }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 dark:bg-[#0F172A]/95 backdrop-blur-sm border-b border-[#E5E7EB] dark:border-[#1E293B] transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Zone 1: Single-element Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('finder')}
          className="font-sans text-base sm:text-xl font-bold tracking-tight text-[#111827] dark:text-[#FFFFFF] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA]"
        >
          Evident ClassUp
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
                  isActive
                    ? 'text-[#111827] dark:text-[#FFFFFF] border-[#1E3A8A] dark:border-[#60A5FA]'
                    : 'text-[#5A626A] dark:text-[#94A3B8] border-transparent hover:text-[#111827] dark:hover:text-[#FFFFFF]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Switch + Primary Action */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <ThemeToggle compact />
          {activeSection === 'finder' ? (
            <button
              type="button"
              onClick={() => onNavigate('directory')}
              className="px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA]"
            >
              <span className="sm:hidden">Universities</span>
              <span className="hidden sm:inline">Browse Universities</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('finder')}
              className="px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA]"
            >
              <span className="sm:hidden">Finder</span>
              <span className="hidden sm:inline">Check Eligibility</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile & small-tablet navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden border-t border-[#E5E7EB] dark:border-[#1E293B] px-3 sm:px-6 flex items-center justify-around sm:justify-start sm:gap-6 overflow-x-auto text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`min-h-[38px] px-1 py-2 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'text-[#111827] dark:text-[#FFFFFF] border-[#1E3A8A] dark:border-[#60A5FA] font-semibold'
                  : 'text-[#5A626A] dark:text-[#94A3B8] border-transparent'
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
