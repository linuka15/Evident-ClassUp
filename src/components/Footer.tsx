import React from 'react';
import { AppSection } from '../types/catalog';

interface FooterProps {
  onNavigate: (section: AppSection) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-white border-t border-[#EBE6DF] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#EBE6DF]">
          {/* Brand Summary */}
          <div className="md:col-span-5 space-y-2.5">
            <button
              type="button"
              onClick={() => onNavigate('finder')}
              className="font-display text-lg font-semibold text-[#1C1917] cursor-pointer"
            >
              Evident ClassUp
            </button>
            <p className="text-sm text-[#57534E] max-w-sm leading-relaxed">
              Helping Sri Lankan GCE A/L students explore eligible university degree programs based on their stream and three selected subjects.
            </p>
          </div>

          {/* Navigation */}
          <div className="md:col-span-3 space-y-2.5">
            <h2 className="text-xs uppercase tracking-widest text-[#78716C] font-medium">
              Explore
            </h2>
            <ul className="space-y-2 text-sm text-[#57534E]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('finder')}
                  className="hover:text-[#1C1917] transition-colors cursor-pointer"
                >
                  Eligibility Finder
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('directory')}
                  className="hover:text-[#1C1917] transition-colors cursor-pointer"
                >
                  Universities &amp; Subjects
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="hover:text-[#1C1917] transition-colors cursor-pointer"
                >
                  About Evident ClassUp
                </button>
              </li>
            </ul>
          </div>

          {/* Connect / Facebook */}
          <div className="md:col-span-4 space-y-2.5">
            <h2 className="text-xs uppercase tracking-widest text-[#78716C] font-medium">
              Community
            </h2>
            <p className="text-sm text-[#57534E]">
              Follow us on Facebook for new degree updates and student guides.
            </p>
            <div>
              <a
                href="https://www.facebook.com/evidentClassUp/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#1E3A8A] hover:underline"
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M22 12.06C22 6.504 17.523 2 12 2S2 6.504 2 12.06c0 5.022 3.657 9.184 8.438 9.94v-7.03H7.898v-2.91h2.54V9.845c0-2.522 1.492-3.915 3.777-3.915 1.094 0 2.238.197 2.238.197v2.476h-1.26c-1.243 0-1.63.775-1.63 1.57v1.888h2.773l-.443 2.91h-2.33V22c4.78-.756 8.437-4.918 8.437-9.94Z" />
                </svg>
                <span>facebook.com/evidentClassUp</span>
              </a>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#78716C]">
          <span>&copy; {currentYear} Evident ClassUp. All rights reserved.</span>
          <span>Sri Lankan GCE A/L University Degree Guide</span>
        </div>
      </div>
    </footer>
  );
}
