import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#0B111E] text-[#1A1D20] dark:text-[#F1F5F9] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-8">
            <p className="text-xs font-semibold tracking-wider text-[#1E3A8A] dark:text-[#60A5FA] mb-2">
              Application Recovery
            </p>
            <h1 className="text-2xl font-display font-bold mb-3">
              Something interrupted the workspace
            </h1>
            <p className="text-sm text-[#5A626A] dark:text-[#94A3B8] mb-6 break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-semibold bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white rounded-lg transition-colors cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
