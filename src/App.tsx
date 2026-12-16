/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AboutView } from './components/AboutView';
import { AdminPage } from './components/AdminPage';
import { EligibilityFinder } from './components/EligibilityFinder';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { TopBar } from './components/TopBar';
import { UniversityDirectory } from './components/UniversityDirectory';
import { CatalogProvider } from './context/CatalogContext';
import { PublicThemeProvider, usePublicTheme } from './context/ThemeContext';
import { AppSection } from './types/catalog';

type RouteState =
  | { kind: 'admin' }
  | { kind: 'public'; section: AppSection };

const BASE_PREFIX = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

function stripBasePath(pathname: string): string {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (BASE_PREFIX && (normalized === BASE_PREFIX || normalized.startsWith(`${BASE_PREFIX}/`))) {
    return normalized.slice(BASE_PREFIX.length) || '/';
  }
  return normalized;
}

function withBasePath(routePath: string): string {
  const cleanRoute = routePath.startsWith('/') ? routePath : `/${routePath}`;
  if (!BASE_PREFIX) {
    return cleanRoute;
  }
  return cleanRoute === '/' ? `${BASE_PREFIX}/` : `${BASE_PREFIX}${cleanRoute}`;
}

function parseLocation(pathname: string, hash = ''): RouteState {
  const hashClean = hash.replace(/^#/, '').replace(/\/+$/, '');
  const clean = hashClean.startsWith('/') ? hashClean : stripBasePath(pathname);
  if (clean === '/admin') {
    return { kind: 'admin' };
  }
  if (clean === '/universities') {
    return { kind: 'public', section: 'directory' };
  }
  if (clean === '/about') {
    return { kind: 'public', section: 'about' };
  }
  return { kind: 'public', section: 'finder' };
}

function sectionToPath(section: AppSection): string {
  switch (section) {
    case 'finder':
      return withBasePath('/');
    case 'directory':
      return withBasePath('/universities');
    case 'about':
      return withBasePath('/about');
  }
}

function AppShell() {
  const [route, setRoute] = useState<RouteState>(() =>
    parseLocation(window.location.pathname, window.location.hash)
  );
  const { theme } = usePublicTheme();

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseLocation(window.location.pathname, window.location.hash));
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onPopState);
    };
  }, []);

  useEffect(() => {
    const useDarkRoot = route.kind === 'admin' || theme === 'dark';
    document.documentElement.classList.toggle('dark', useDarkRoot);
  }, [route.kind, theme]);

  const navigateToSection = useCallback((section: AppSection) => {
    const nextPath = sectionToPath(section);
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute({ kind: 'public', section });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const exitAdmin = useCallback(() => {
    window.history.pushState({}, '', withBasePath('/'));
    setRoute({ kind: 'public', section: 'finder' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (route.kind === 'admin') {
    return <AdminPage onExitAdmin={exitAdmin} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#1A1D20] dark:bg-[#0B111E] dark:text-[#F1F5F9] transition-colors duration-200">
      <TopBar activeSection={route.section} onNavigate={navigateToSection} />

      <main className="flex-1">
        {route.section === 'finder' && (
          <EligibilityFinder onNavigate={navigateToSection} />
        )}
        {route.section === 'directory' && (
          <UniversityDirectory onNavigate={navigateToSection} />
        )}
        {route.section === 'about' && (
          <AboutView onNavigate={navigateToSection} />
        )}
      </main>

      <Footer onNavigate={navigateToSection} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PublicThemeProvider>
        <CatalogProvider>
          <AppShell />
        </CatalogProvider>
      </PublicThemeProvider>
    </ErrorBoundary>
  );
}
