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

  useEffect(() => {
    const routeMeta =
      route.kind === 'admin'
        ? {
            title: 'Admin Console – Evident ClassUp',
            description: 'Catalog management console for Evident ClassUp.',
            robots: 'noindex, nofollow',
          }
        : route.section === 'directory'
          ? {
              title: 'Universities of Sri Lanka – Evident ClassUp Directory',
              description:
                'Browse universities of Sri Lanka, faculties, and Science, Arts, Commerce, and Technology degree programs with UGC handbook eligibility details.',
              robots: 'index, follow',
            }
          : route.section === 'about'
            ? {
                title: 'About UGC Campus Book Guide – Evident ClassUp',
                description:
                  'Learn how Evident ClassUp maps GCE A/L subject combinations and results to Sri Lankan UGC university degree eligibility requirements.',
                robots: 'index, follow',
              }
            : {
                title: 'Evident ClassUp – Sri Lanka A/L University Finder',
                description:
                  'Check eligible Sri Lankan university degrees by A/L results and 3 subjects across Science, Arts, Commerce, and Technology using our UGC campus book guide.',
                robots: 'index, follow',
              };

    document.title = routeMeta.title;

    const setMetaTag = (selector: string, attrName: 'name' | 'property', attrVal: string, content: string) => {
      let el = document.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrVal);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const currentUrl = window.location.origin + window.location.pathname;
    setMetaTag('meta[name="description"]', 'name', 'description', routeMeta.description);
    setMetaTag('meta[name="robots"]', 'name', 'robots', routeMeta.robots);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', routeMeta.title);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', routeMeta.description);
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', currentUrl);
    setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', routeMeta.title);
    setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', routeMeta.description);

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', currentUrl);
  }, [route]);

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
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-[#F6F7F9] text-[#1A1D20] dark:bg-[#0B111E] dark:text-[#F1F5F9] transition-colors duration-200">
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
