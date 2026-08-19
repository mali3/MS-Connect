import React from 'react';
import { SITE_EMAIL, SITE_NAME } from '../seo';

interface Props {
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Without this, a single render-time throw (a malformed CSV row, a corrupt
 * localStorage payload) blanks the whole site with no message at all.
 */
class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary] Unhandled render error:', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fff4eb] px-4 py-16">
        <div className="w-full max-w-lg rounded-2xl border border-brand-200 bg-white p-8 text-center shadow-xl sm:p-10">
          <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-brand-100">
            <svg viewBox="0 0 24 24" className="h-7 w-7 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
            </svg>
          </span>
          <h1 className="mb-2 text-2xl font-extrabold tracking-tight text-stone-900">Something went wrong</h1>
          <p className="mb-6 text-sm leading-relaxed text-stone-600">
            {SITE_NAME} hit an unexpected error while rendering this page. Reloading usually fixes it. If it keeps
            happening, please let us know at{' '}
            <a href={`mailto:${SITE_EMAIL}`} className="font-bold text-brand-600 underline">
              {SITE_EMAIL}
            </a>
            .
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-stone-900 px-6 py-3 text-xs font-black uppercase tracking-widest text-white transition-colors hover:bg-brand-600"
            >
              Reload page
            </button>
            <a
              href="/"
              className="rounded-xl border-2 border-brand-200 px-6 py-3 text-xs font-black uppercase tracking-widest text-stone-700 transition-colors hover:bg-brand-50"
            >
              Back to home
            </a>
          </div>
          <details className="mt-6 text-left">
            <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-widest text-stone-400">
              Technical details
            </summary>
            <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-stone-50 p-3 text-[11px] text-stone-600">
              {error.message}
            </pre>
          </details>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
