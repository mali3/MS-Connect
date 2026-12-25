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
      <div className="flex min-h-screen items-center justify-center bg-ivory px-4 py-16">
        <div className="w-full max-w-lg rounded-2xl border border-brand-200 bg-white p-8 text-center shadow-sm sm:p-10">
          <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-brand-100">
            <svg viewBox="0 0 24 24" className="h-7 w-7 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
            </svg>
          </span>
          <h1 className="mb-2 text-2xl font-extrabold tracking-tight text-brand-800">Something went wrong</h1>
          <p className="mb-6 text-sm leading-relaxed text-charcoal">
            {SITE_NAME} hit an unexpected error while rendering this page. Reloading usually fixes it. If it keeps
            happening, please let us know at{' '}
            <a href={`mailto:${SITE_EMAIL}`} className="break-all font-bold text-brand-600 underline hover:text-brand-800">
              {SITE_EMAIL}
            </a>
            .
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-700"
            >
              Reload page
            </button>
            <a
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-brand-600 px-6 py-2.5 text-sm font-bold text-brand-800 transition-colors hover:bg-mist"
            >
              Back to home
            </a>
          </div>
          <details className="mt-6 text-left">
            <summary className="cursor-pointer text-xs font-bold uppercase tracking-wider text-muted">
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
