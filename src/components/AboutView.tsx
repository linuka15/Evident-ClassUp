import React from 'react';
import { AppSection } from '../types/catalog';
import { ThemeToggle } from './ThemeToggle';

interface AboutViewProps {
  onNavigate: (section: AppSection) => void;
}

export function AboutView({ onNavigate }: AboutViewProps) {
  return (
    <div>
      {/* Alternating Institutional About Header */}
      <div className="bg-[#FFFFFF] dark:bg-[#0F172A] border-b border-[#E5E7EB] dark:border-[#1E293B] transition-colors duration-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
            <p className="text-xs font-semibold tracking-wider text-[#1E3A8A] dark:text-[#60A5FA]">
              About Evident ClassUp
            </p>
            <ThemeToggle />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1A1D20] dark:text-[#F1F5F9] max-w-2xl mb-4">
            Clarity for Sri Lankan A/L students choosing university pathways
          </h1>
          <p className="text-base text-[#5A626A] dark:text-[#94A3B8] max-w-2xl leading-relaxed">
            Evident ClassUp is an academic planning guide built for Sri Lankan GCE Advanced Level students, parents, and educators to quickly verify which university degree programs align with a chosen A/L stream and three-subject combination.
          </p>
        </div>
      </div>

      {/* Main Editorial Content */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="space-y-8">
          <article className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-6 sm:p-8 transition-colors duration-200">
            <h2 className="font-display text-2xl font-semibold text-[#1A1D20] dark:text-[#F1F5F9] mb-3">
              Why we built this platform
            </h2>
            <p className="text-sm text-[#5A626A] dark:text-[#94A3B8] leading-relaxed mb-4">
              Selecting A/L subjects and navigating university admission handbooks can be overwhelming. Many degree programs accept multiple valid three-subject combinations across different faculties and universities, making it difficult to check every pathway manually.
            </p>
            <p className="text-sm text-[#5A626A] dark:text-[#94A3B8] leading-relaxed">
              Evident ClassUp organizes verified stream requirements, subject combinations, and institutional directories in one calm, searchable workspace—so students can explore both exact matches and near-match options that are just one subject away.
            </p>
          </article>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-6 transition-colors duration-200">
              <h3 className="font-display text-xl font-semibold text-[#1A1D20] dark:text-[#F1F5F9] mb-2">
                Deterministic Subject Matching
              </h3>
              <p className="text-sm text-[#5A626A] dark:text-[#94A3B8] leading-relaxed">
                Every eligibility check is evaluated directly against curated stream rules, required core subjects, and elective subject pools—showing the exact reason why a program qualifies or what is missing.
              </p>
            </article>

            <article className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-6 transition-colors duration-200">
              <h3 className="font-display text-xl font-semibold text-[#1A1D20] dark:text-[#F1F5F9] mb-2">
                University &amp; Subject Index
              </h3>
              <p className="text-sm text-[#5A626A] dark:text-[#94A3B8] leading-relaxed">
                Browse registered Sri Lankan universities, explore faculties, and inspect the full A/L subject index to see how each subject connects to undergraduate opportunities.
              </p>
            </article>
          </div>

          <article className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 transition-colors duration-200">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1A1D20] dark:text-[#F1F5F9] mb-1.5">
                Connect with Evident ClassUp
              </h2>
              <p className="text-sm text-[#5A626A] dark:text-[#94A3B8]">
                Follow our official Facebook page for updates, new university additions, and A/L guidance.
              </p>
            </div>
            <a
              href="https://www.facebook.com/evidentClassUp/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white rounded-lg transition-colors shrink-0 whitespace-nowrap"
            >
              Follow on Facebook
            </a>
          </article>
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4 pt-6 border-t border-[#E5E7EB] dark:border-[#1E293B]">
          <button
            type="button"
            onClick={() => onNavigate('finder')}
            className="px-5 py-2.5 text-sm font-semibold bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white rounded-lg transition-colors cursor-pointer"
          >
            Open Eligibility Finder
          </button>
          <button
            type="button"
            onClick={() => onNavigate('directory')}
            className="px-5 py-2.5 text-sm font-medium bg-[#FFFFFF] dark:bg-[#131C2E] text-[#1A1D20] dark:text-[#F1F5F9] border border-[#D1D5DB] dark:border-[#334155] rounded-lg hover:bg-[#EFF1F5] dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            Browse Universities
          </button>
        </div>
      </section>
    </div>
  );
}
