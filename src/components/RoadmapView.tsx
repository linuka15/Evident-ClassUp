import React from 'react';
import { AppSection } from '../types/catalog';

interface RoadmapViewProps {
  onNavigate: (section: AppSection) => void;
}

export function RoadmapView({ onNavigate }: RoadmapViewProps) {
  const stages = [
    {
      index: '01',
      title: 'Catalog Foundation & 3-Subject Eligibility Finder',
      status: 'Active in Current Release',
      description:
        'Curate A/L streams, subjects, Sri Lankan universities, and multi-pathway degree eligibility rules step-by-step or via bulk JSON import. Students pick their stream and up to three subjects to inspect matching degree programs in real time.',
      capabilities: [
        'Guided 5-step Catalog Studio (Streams, Subjects, Universities, Courses, Bulk Import)',
        'Multi-pathway 3-subject rules (Required core + Elective pick combinations)',
        'Real-time Eligibility Finder with 1-subject-away Near Match discovery',
        'University & Subject directory synced with cloud Firestore persistence',
      ],
    },
    {
      index: '02',
      title: 'Single-Course Profile Cards & Academic Prospectuses',
      status: 'Planned Next',
      description:
        'Transform every eligible degree row into a dedicated, editorial course profile card and deep-dive page so students can compare curriculum structure, campus life, intake capacity, and graduate career tracks.',
      capabilities: [
        'Dedicated Course Profile Cards with duration, medium, and intake capacity',
        'Faculty highlights, specialization tracks, and career pathway summaries',
        'Side-by-side course comparison drawer for shortlisted degrees',
        'Reuses Stage 1 optional profile fields without re-entering existing courses',
      ],
    },
    {
      index: '03',
      title: 'Per-University Interactive Z-Score Calculators',
      status: 'Planned Future',
      description:
        'Attach university-specific and district-quota Z-score calibration tools directly onto each university and course profile, helping students estimate competitiveness alongside subject eligibility.',
      capabilities: [
        'Per-university Z-score calculator widgets calibrated to stream and subject weights',
        'District cutoff reference tables (Merit vs. District Quota comparisons)',
        'Eligibility + Z-score readiness band indicators on course cards',
        'Built cleanly on top of Stage 1 university & course records',
      ],
    },
  ];

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="border-b border-[#EBE6DF] pb-8 mb-10">
        <p className="text-xs uppercase tracking-widest text-[#57534E] mb-3">
          Phased Build Architecture
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1917] max-w-2xl mb-4">
          Step-by-step rollout from catalog curation to Z-score planning
        </h1>
        <p className="text-base text-[#57534E] max-w-2xl leading-relaxed">
          Stage 1 establishes the structured university, subject, and course database so every record you provide today powers course profile cards and Z-score calculators tomorrow without rework.
        </p>
      </div>

      <div className="space-y-8">
        {stages.map((stage) => (
          <article
            key={stage.index}
            className="bg-white border border-[#EBE6DF] rounded-xl p-6 sm:p-8"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-4 mb-3">
              <div className="flex items-baseline gap-3">
                <span className="font-mono-tabular text-sm text-[#57534E]">
                  Stage {stage.index}
                </span>
                <h2 className="font-display text-2xl font-medium text-[#1C1917]">
                  {stage.title}
                </h2>
              </div>
              <span
                className={`text-xs font-medium ${
                  stage.index === '01' ? 'text-[#14532D]' : 'text-[#57534E]'
                }`}
              >
                {stage.status}
              </span>
            </div>

            <p className="text-sm text-[#57534E] max-w-3xl mb-5 leading-relaxed">
              {stage.description}
            </p>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#EBE6DF] pt-5 text-sm text-[#1C1917]">
              {stage.capabilities.map((cap) => (
                <li key={cap} className="flex items-start gap-2.5">
                  <span aria-hidden="true" className="text-[#1E3A8A] font-semibold">
                    ·
                  </span>
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-4 pt-6 border-t border-[#EBE6DF]">
        <button
          type="button"
          onClick={() => onNavigate('studio')}
          className="px-5 py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] transition-colors cursor-pointer"
        >
          Open Catalog Studio
        </button>
        <button
          type="button"
          onClick={() => onNavigate('finder')}
          className="px-5 py-2.5 text-sm font-medium bg-white text-[#1C1917] border border-[#D6CEBE] rounded-lg hover:bg-[#F4F0E8] transition-colors cursor-pointer"
        >
          Go to Eligibility Finder
        </button>
      </div>
    </section>
  );
}
