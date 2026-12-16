import React from 'react';
import { AppSection } from '../types/catalog';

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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('finder')}
          className="font-display text-xl font-bold tracking-tight text-[#1A1D20] dark:text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA]"
        >
          Evident ClassUp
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
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
                  isActive
                    ? 'text-[#1A1D20] dark:text-[#F1F5F9] border-[#1E3A8A] dark:border-[#60A5FA]'
                    : 'text-[#5A626A] dark:text-[#94A3B8] border-transparent hover:text-[#1A1D20] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {activeSection === 'finder' ? (
            <button
              type="button"
              onClick={() => onNavigate('directory')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA]"
            >
              Browse Universities
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('finder')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA]"
            >
              Check Eligibility
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden border-t border-[#E5E7EB] dark:border-[#1E293B] px-4 py-2 flex items-center gap-5 overflow-x-auto text-xs font-medium"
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
                  ? 'text-[#1A1D20] dark:text-[#F1F5F9] border-[#1E3A8A] dark:border-[#60A5FA]'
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
