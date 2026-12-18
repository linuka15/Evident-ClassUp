import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { usePublicTheme } from '../context/ThemeContext';

interface ThemeToggleProps {
  compact?: boolean;
}

export function ThemeToggle({ compact = false }: ThemeToggleProps) {
  const { theme, setTheme } = usePublicTheme();

  return (
    <div
      role="group"
      aria-label="Theme appearance"
      className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EFF1F5] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] shrink-0"
    >
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={theme === 'dark'}
        aria-label="Dark theme"
        className={`inline-flex items-center gap-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
          compact ? 'px-2 sm:px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs'
        } ${
          theme === 'dark'
            ? 'bg-[#1E293B] text-[#F1F5F9] shadow-xs'
            : 'text-[#5A626A] hover:text-[#1A1D20]'
        }`}
      >
        <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className={compact ? 'hidden sm:inline' : ''}>Dark</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={theme === 'light'}
        aria-label="Light theme"
        className={`inline-flex items-center gap-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
          compact ? 'px-2 sm:px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs'
        } ${
          theme === 'light'
            ? 'bg-[#FFFFFF] text-[#1A1D20] shadow-xs'
            : 'text-[#94A3B8] hover:text-[#F1F5F9]'
        }`}
      >
        <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className={compact ? 'hidden sm:inline' : ''}>Light</span>
      </button>
    </div>
  );
}
