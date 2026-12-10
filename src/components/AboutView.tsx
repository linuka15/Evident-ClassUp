import React from 'react';
import { AppSection } from '../types/catalog';

interface AboutViewProps {
  onNavigate: (section: AppSection) => void;
}

export function AboutView({ onNavigate }: AboutViewProps) {
  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="border-b border-[#EBE6DF] pb-8 mb-10">
        <p className="text-xs uppercase tracking-widest text-[#57534E] mb-3">
          About Evident ClassUp
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1917] max-w-2xl mb-4">
          Clarity for Sri Lankan A/L students choosing university pathways
        </h1>
        <p className="text-base text-[#57534E] max-w-2xl leading-relaxed">
          Evident ClassUp is an academic planning guide built for Sri Lankan GCE Advanced Level students, parents, and educators to quickly verify which university degree programs align with a chosen A/L stream and three-subject combination.
        </p>
      </div>

      <div className="space-y-8">
        <article className="bg-white border border-[#EBE6DF] rounded-xl p-6 sm:p-8">
          <h2 className="font-display text-2xl font-medium text-[#1C1917] mb-3">
            Why we built this platform
          </h2>
          <p className="text-sm text-[#57534E] leading-relaxed mb-4">
            Selecting A/L subjects and navigating university admission handbooks can be overwhelming. Many degree programs accept multiple valid three-subject combinations across different faculties and universities, making it difficult to check every pathway manually.
          </p>
          <p className="text-sm text-[#57534E] leading-relaxed">
            Evident ClassUp organizes verified stream requirements, subject combinations, and institutional directories in one calm, searchable workspace—so students can explore both exact matches and near-match options that are just one subject away.
          </p>
        </article>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <article className="bg-white border border-[#EBE6DF] rounded-xl p-6">
            <h3 className="font-display text-xl font-medium text-[#1C1917] mb-2">
              Deterministic Subject Matching
            </h3>
            <p className="text-sm text-[#57534E] leading-relaxed">
              Every eligibility check is evaluated directly against curated stream rules, required core subjects, and elective subject pools—showing the exact reason why a program qualifies or what is missing.
            </p>
          </article>

          <article className="bg-white border border-[#EBE6DF] rounded-xl p-6">
            <h3 className="font-display text-xl font-medium text-[#1C1917] mb-2">
              University &amp; Subject Index
            </h3>
            <p className="text-sm text-[#57534E] leading-relaxed">
              Browse registered Sri Lankan universities, explore faculties, and inspect the full A/L subject index to see how each subject connects to undergraduate opportunities.
            </p>
          </article>
        </div>

        <article className="bg-white border border-[#EBE6DF] rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <h2 className="font-display text-xl font-medium text-[#1C1917] mb-1.5">
              Connect with Evident ClassUp
            </h2>
            <p className="text-sm text-[#57534E]">
              Follow our official Facebook page for updates, new university additions, and A/L guidance.
            </p>
          </div>
          <a
            href="https://www.facebook.com/evidentClassUp/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] transition-colors shrink-0 whitespace-nowrap"
          >
            Follow on Facebook
          </a>
        </article>
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-4 pt-6 border-t border-[#EBE6DF]">
        <button
          type="button"
          onClick={() => onNavigate('finder')}
          className="px-5 py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] transition-colors cursor-pointer"
        >
          Open Eligibility Finder
        </button>
        <button
          type="button"
          onClick={() => onNavigate('directory')}
          className="px-5 py-2.5 text-sm font-medium bg-white text-[#1C1917] border border-[#D6CEBE] rounded-lg hover:bg-[#F4F0E8] transition-colors cursor-pointer"
        >
          Browse Universities
        </button>
      </div>
    </section>
  );
}
