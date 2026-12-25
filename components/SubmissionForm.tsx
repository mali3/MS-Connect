import React from 'react';
import { SITE_EMAIL } from '../seo';

/**
 * Online resource registration is temporarily disabled until a secure
 * server-side submission workflow is ready. Do not collect or persist
 * registration data in browser-local storage.
 */
const SubmissionForm: React.FC = () => {
  return (
    <div className="rounded-2xl border border-brand-200 bg-white p-6 shadow-sm sm:p-10">
      <div className="mx-auto max-w-xl text-center">
        <span className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-600">
          <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
            />
          </svg>
        </span>
        <h2 className="mb-3 text-xl font-bold text-brand-800 sm:text-2xl">
          Online submissions are temporarily unavailable
        </h2>
        <p className="leading-relaxed text-charcoal">
          We are not accepting online resource registrations right now while we build a secure submission workflow. To
          request a new listing or update an existing clinic, rehabilitation center, or support group, please email us
          directly at{' '}
          <a href={`mailto:${SITE_EMAIL}`} className="break-all font-bold text-brand-600 underline hover:text-brand-800">
            {SITE_EMAIL}
          </a>
          .
        </p>
        <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950">
          <strong>Privacy notice:</strong> Please do not send personal medical information, diagnoses, test results, or
          other sensitive health details by email.
        </p>
      </div>
    </div>
  );
};

export default SubmissionForm;
