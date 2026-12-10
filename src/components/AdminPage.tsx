import React from 'react';
import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { CatalogStudio } from './CatalogStudio';

interface AdminPageProps {
  onExitAdmin: () => void;
}

export function AdminPage({ onExitAdmin }: AdminPageProps) {
  const { authReady, user, isAdmin, signingIn, authError, clearAuthError, signInAsCurator, signOutUser } =
    useCatalog();

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      {/* Dedicated Admin Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-[#EBE6DF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <span className="font-display text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0">
              Evident ClassUp
            </span>
            <span aria-hidden="true" className="text-[#D6CEBE]">
              /
            </span>
            <span className="text-sm font-medium text-[#57534E] whitespace-nowrap shrink-0">
              Admin Console
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D6CEBE] rounded-lg hover:bg-[#F4F0E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Public Site
            </button>
            {user && (
              <button
                type="button"
                onClick={() => signOutUser()}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#1C1917] rounded-lg hover:bg-[#292524] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {!authReady ? (
          <div className="max-w-md mx-auto px-4 py-20">
            <div className="bg-white border border-[#EBE6DF] rounded-xl p-8 space-y-4 animate-pulse">
              <div className="h-5 w-32 bg-[#F4F0E8] rounded" />
              <div className="h-8 w-56 bg-[#F4F0E8] rounded" />
              <div className="h-10 w-full bg-[#F4F0E8] rounded" />
            </div>
          </div>
        ) : !user ? (
          <div className="max-w-md mx-auto px-4 py-20">
            <div className="bg-white border border-[#EBE6DF] rounded-xl p-8 space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#57534E] mb-2">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Restricted Access</span>
                </div>
                <h1 className="font-display text-2xl font-semibold text-[#1C1917]">
                  Curator Admin Sign In
                </h1>
                <p className="text-sm text-[#57534E] mt-2 leading-relaxed">
                  Sign in with your authorized curator Google account to add, edit, or publish A/L streams, subjects, universities, and degree courses.
                </p>
              </div>

              {authError && (
                <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3.5 py-2.5 text-xs text-[#92400E] flex items-start justify-between gap-3">
                  <span>{authError}</span>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="underline shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => signInAsCurator()}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A8A] rounded-lg hover:bg-[#172E6E] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {signingIn ? 'Opening Google Sign-In…' : 'Sign in with Google'}
                </button>
                <button
                  type="button"
                  onClick={onExitAdmin}
                  className="w-full py-2.5 px-4 text-sm font-medium text-[#57534E] bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg hover:text-[#1C1917] transition-colors cursor-pointer"
                >
                  Return to Public Site
                </button>
              </div>
            </div>
          </div>
        ) : !isAdmin ? (
          <div className="max-w-md mx-auto px-4 py-20">
            <div className="bg-white border border-[#EBE6DF] rounded-xl p-8 space-y-5">
              <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#B45309]">
                <ShieldAlert className="w-4 h-4" />
                <span>Curator Permission Required</span>
              </div>
              <h1 className="font-display text-2xl font-semibold text-[#1C1917]">
                Account not authorized
              </h1>
              <p className="text-sm text-[#57534E] leading-relaxed">
                You are signed in as <strong className="text-[#1C1917]">{user.email}</strong>, which does not have curator access to modify the Evident ClassUp catalog.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A8A] rounded-lg hover:bg-[#172E6E] cursor-pointer"
                >
                  Switch Google Account
                </button>
                <button
                  type="button"
                  onClick={onExitAdmin}
                  className="px-4 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D6CEBE] rounded-lg hover:bg-[#F4F0E8] cursor-pointer"
                >
                  Return to Public Site
                </button>
              </div>
            </div>
          </div>
        ) : (
          <CatalogStudio />
        )}
      </main>
    </div>
  );
}
