/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { CatalogStudio } from './components/CatalogStudio';
import { EligibilityFinder } from './components/EligibilityFinder';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RoadmapView } from './components/RoadmapView';
import { TopBar } from './components/TopBar';
import { UniversityDirectory } from './components/UniversityDirectory';
import { CatalogProvider } from './context/CatalogContext';
import { AppSection } from './types/catalog';

function AppShell() {
  const [activeSection, setActiveSection] = useState<AppSection>('finder');

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      <TopBar activeSection={activeSection} onNavigate={setActiveSection} />

      <main className="flex-1">
        {activeSection === 'finder' && (
          <EligibilityFinder onNavigate={setActiveSection} />
        )}
        {activeSection === 'directory' && (
          <UniversityDirectory onNavigate={setActiveSection} />
        )}
        {activeSection === 'studio' && <CatalogStudio />}
        {activeSection === 'roadmap' && (
          <RoadmapView onNavigate={setActiveSection} />
        )}
      </main>

      <footer className="border-t border-[#EBE6DF] py-6 px-4 sm:px-6 lg:px-8 mt-12">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[#57534E]">
          <span>Lanka A/L Path · Sri Lankan GCE A/L Degree Eligibility Guide</span>
          <span>Stage 1: Catalog &amp; Subject Finder</span>
        </div>
      </footer>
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
