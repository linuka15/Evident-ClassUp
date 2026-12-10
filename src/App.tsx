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
import { AppSection } from './types/catalog';

type RouteState =
  | { kind: 'admin' }
  | { kind: 'public'; section: AppSection };

function parseLocation(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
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
      return '/';
    case 'directory':
      return '/universities';
    case 'about':
      return '/about';
  }
}

function AppShell() {
  const [route, setRoute] = useState<RouteState>(() =>
    parseLocation(window.location.pathname)
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseLocation(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToSection = useCallback((section: AppSection) => {
    const nextPath = sectionToPath(section);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute({ kind: 'public', section });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const exitAdmin = useCallback(() => {
    window.history.pushState({}, '', '/');
    setRoute({ kind: 'public', section: 'finder' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (route.kind === 'admin') {
    return <AdminPage onExitAdmin={exitAdmin} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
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
      <CatalogProvider>
        <AppShell />
      </CatalogProvider>
    </ErrorBoundary>
  );
}
