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
    <div className="admin-dark min-h-screen flex flex-col bg-[#0B0F17] text-[#F1F5F9]">
      {/* Dedicated Admin Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0F17]/95 backdrop-blur-sm border-b border-[#243044]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <span className="font-display text-xl font-semibold tracking-wide text-[#F1F5F9] whitespace-nowrap shrink-0">
              Evident ClassUp
            </span>
            <span aria-hidden="true" className="text-[#334155]">
              /
            </span>
            <span className="text-sm font-medium text-[#94A3B8] whitespace-nowrap shrink-0">
              Admin Console
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#E2E8F0] bg-[#131A26] border border-[#2D3B52] rounded-lg hover:bg-[#192233] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Public Site
            </button>
            {user && (
              <button
                type="button"
                onClick={() => signOutUser()}
                className="px-3.5 py-2 text-xs font-medium text-[#F1F5F9] bg-[#1E293B] border border-[#334155] rounded-lg hover:bg-[#334155] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
            <div className="bg-[#131A26] border border-[#243044] rounded-xl p-8 space-y-4 animate-pulse">
              <div className="h-5 w-32 bg-[#1E293B] rounded" />
              <div className="h-8 w-56 bg-[#1E293B] rounded" />
              <div className="h-10 w-full bg-[#1E293B] rounded" />
            </div>
          </div>
        ) : !user ? (
          <div className="max-w-md mx-auto px-4 py-20">
            <div className="bg-[#131A26] border border-[#243044] rounded-xl p-8 space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wider text-[#94A3B8] mb-2">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Restricted Access</span>
                </div>
                <h1 className="font-display text-2xl font-semibold text-[#F1F5F9]">
                  Curator Admin Sign In
                </h1>
                <p className="text-sm text-[#94A3B8] mt-2 leading-relaxed">
                  Sign in with your authorized curator Google account to add, edit, or publish A/L streams, subjects, universities, and degree courses.
                </p>
              </div>

              {authError && (
                <div className="bg-[#451A03]/50 border border-[#92400E] rounded-lg px-3.5 py-2.5 text-xs text-[#FCD34D] flex items-start justify-between gap-3">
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
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {signingIn ? 'Opening Google Sign-In…' : 'Sign in with Google'}
                </button>
                <button
                  type="button"
                  onClick={onExitAdmin}
                  className="w-full py-2.5 px-4 text-sm font-medium text-[#CBD5E1] bg-[#0F1520] border border-[#243044] rounded-lg hover:text-[#F1F5F9] hover:border-[#334155] transition-colors cursor-pointer"
                >
                  Return to Public Site
                </button>
              </div>
            </div>
          </div>
        ) : !isAdmin ? (
          <div className="max-w-md mx-auto px-4 py-20">
            <div className="bg-[#131A26] border border-[#243044] rounded-xl p-8 space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wider text-[#FBBF24]">
                <ShieldAlert className="w-4 h-4" />
                <span>Curator Permission Required</span>
              </div>
              <h1 className="font-display text-2xl font-semibold text-[#F1F5F9]">
                Account not authorized
              </h1>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                You are signed in as <strong className="text-[#F1F5F9]">{user.email}</strong>, which does not have curator access to modify the Evident ClassUp catalog.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] cursor-pointer"
                >
                  Switch Google Account
                </button>
                <button
                  type="button"
                  onClick={onExitAdmin}
                  className="px-4 py-2 text-xs font-medium text-[#E2E8F0] bg-[#0F1520] border border-[#2D3B52] rounded-lg hover:bg-[#192233] cursor-pointer"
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
