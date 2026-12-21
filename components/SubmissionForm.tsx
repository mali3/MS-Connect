import React, { useState } from 'react';
import { Resource, ResourceType, SubmissionStatus } from '../types';
import { StorageService } from '../services/storage';
import { MICHIGAN_CENTER, MI_ZIPS } from '../constants';
import { SITE_EMAIL, SITE_NAME } from '../seo';

const US_STATES: { code: string; name: string }[] = [
  { code: 'AL', name: 'Alabama' }, { code: 'AK', name: 'Alaska' }, { code: 'AZ', name: 'Arizona' },
  { code: 'AR', name: 'Arkansas' }, { code: 'CA', name: 'California' }, { code: 'CO', name: 'Colorado' },
  { code: 'CT', name: 'Connecticut' }, { code: 'DE', name: 'Delaware' }, { code: 'FL', name: 'Florida' },
  { code: 'GA', name: 'Georgia' }, { code: 'HI', name: 'Hawaii' }, { code: 'ID', name: 'Idaho' },
  { code: 'IL', name: 'Illinois' }, { code: 'IN', name: 'Indiana' }, { code: 'IA', name: 'Iowa' },
  { code: 'KS', name: 'Kansas' }, { code: 'KY', name: 'Kentucky' }, { code: 'LA', name: 'Louisiana' },
  { code: 'ME', name: 'Maine' }, { code: 'MD', name: 'Maryland' }, { code: 'MA', name: 'Massachusetts' },
  { code: 'MI', name: 'Michigan' }, { code: 'MN', name: 'Minnesota' }, { code: 'MS', name: 'Mississippi' },
  { code: 'MO', name: 'Missouri' }, { code: 'MT', name: 'Montana' }, { code: 'NE', name: 'Nebraska' },
  { code: 'NV', name: 'Nevada' }, { code: 'NH', name: 'New Hampshire' }, { code: 'NJ', name: 'New Jersey' },
  { code: 'NM', name: 'New Mexico' }, { code: 'NY', name: 'New York' }, { code: 'NC', name: 'North Carolina' },
  { code: 'ND', name: 'North Dakota' }, { code: 'OH', name: 'Ohio' }, { code: 'OK', name: 'Oklahoma' },
  { code: 'OR', name: 'Oregon' }, { code: 'PA', name: 'Pennsylvania' }, { code: 'RI', name: 'Rhode Island' },
  { code: 'SC', name: 'South Carolina' }, { code: 'SD', name: 'South Dakota' }, { code: 'TN', name: 'Tennessee' },
  { code: 'TX', name: 'Texas' }, { code: 'UT', name: 'Utah' }, { code: 'VT', name: 'Vermont' },
  { code: 'VA', name: 'Virginia' }, { code: 'WA', name: 'Washington' }, { code: 'WV', name: 'West Virginia' },
  { code: 'WI', name: 'Wisconsin' }, { code: 'WY', name: 'Wyoming' },
];

const CATEGORY_LABELS: Partial<Record<ResourceType, string>> = {
  [ResourceType.SPECIALIST]: 'MS specialist / clinic',
  [ResourceType.REHAB]: 'Rehabilitation center',
  [ResourceType.SUPPORT]: 'Support group',
};

const EMPTY_FORM = {
  name: '',
  email: '',
  address: '',
  city: '',
  state: '',
  zip: '',
  type: ResourceType.SPECIALIST,
  description: '',
  phone: '',
};

const SubmissionForm: React.FC = () => {
  const [formData, setFormData] = useState({ ...EMPTY_FORM });
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const update = (patch: Partial<typeof EMPTY_FORM>) => setFormData((prev) => ({ ...prev, ...patch }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('sending');

    // Approximate coordinates from the zip when we know it, so a pending listing
    // does not silently land in the middle of Michigan. A moderator can refine it.
    const known = MI_ZIPS[formData.zip];
    const newResource: Resource = {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: formData.name,
      address: formData.address,
      city: formData.city,
      state: formData.state,
      zip: formData.zip,
      lat: known ? known.lat : MICHIGAN_CENTER.lat,
      lng: known ? known.lng : MICHIGAN_CENTER.lng,
      type: formData.type,
      description: formData.description,
      phone: formData.phone || undefined,
      status: SubmissionStatus.PENDING,
    };
    StorageService.saveResource(newResource);

    const subject = `${SITE_NAME} new registration: ${formData.name}`;
    const text = [
      'New registration submission:',
      '',
      `Clinic / professional name: ${formData.name}`,
      `Submitter email: ${formData.email}`,
      `Category: ${formData.type}`,
      `Address: ${formData.address}`,
      `City: ${formData.city}`,
      `State: ${formData.state}`,
      `Zip code: ${formData.zip}`,
      `Phone: ${formData.phone || 'not provided'}`,
      '',
      'Description:',
      formData.description,
    ].join('\n');

    try {
      // The old version fired this request and then immediately set
      // window.location.href to a mailto: URL, which aborted it.
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyTo: formData.email, subject, text }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.success !== true || data.delivered !== true) {
        throw new Error(`Request failed with ${res.status}`);
      }
      setStatus('sent');
    } catch (error) {
      console.error('[SubmissionForm] Submission failed:', error);
      setStatus('error');
    }
  };

  const labelClass = 'mb-1.5 block text-sm font-semibold text-stone-700';
  const fieldClass =
    'w-full rounded-lg border border-brand-200 bg-brand-50/30 px-3.5 py-2.5 outline-none transition focus:border-brand-500 focus:bg-white focus:ring-1 focus:ring-brand-500';

  if (status === 'sent') {
    return (
      <div className="animate-scale-in rounded-2xl border border-brand-200 bg-brand-50 p-8 text-center shadow-md sm:p-10">
        <span className="mx-auto mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-brand-100">
          <svg className="h-8 w-8 text-brand-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
          </svg>
        </span>
        <h2 className="mb-2 text-xl font-bold text-brand-950">Submission received</h2>
        <p className="mx-auto max-w-md text-brand-900">
          Thank you. Your listing has been sent to the team for review and will appear on the map once it is approved.
        </p>
        <button
          type="button"
          onClick={() => {
            setFormData({ ...EMPTY_FORM });
            setStatus('idle');
          }}
          className="mt-6 rounded-lg bg-brand-600 px-6 py-2.5 font-bold text-white shadow transition hover:bg-brand-700"
        >
          Submit another
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-brand-200/80 bg-white/95 p-6 shadow-xl sm:p-8">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="sub-name" className={labelClass}>
              Clinic / professional name
            </label>
            <input
              id="sub-name"
              name="organization"
              required
              type="text"
              autoComplete="organization"
              className={fieldClass}
              value={formData.name}
              onChange={(e) => update({ name: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sub-email" className={labelClass}>
              Your email
            </label>
            <input
              id="sub-email"
              name="email"
              required
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className={fieldClass}
              value={formData.email}
              onChange={(e) => update({ email: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="sub-type" className={labelClass}>
              Category
            </label>
            <select
              id="sub-type"
              name="category"
              className={fieldClass}
              value={formData.type}
              onChange={(e) => update({ type: e.target.value as ResourceType })}
            >
              {(Object.keys(CATEGORY_LABELS) as ResourceType[]).map((t) => (
                <option key={t} value={t}>
                  {CATEGORY_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sub-phone" className={labelClass}>
              Phone <span className="font-normal text-stone-400">(optional)</span>
            </label>
            <input
              id="sub-phone"
              name="tel"
              type="tel"
              autoComplete="tel"
              placeholder="(555) 123-4567"
              className={fieldClass}
              value={formData.phone}
              onChange={(e) => update({ phone: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label htmlFor="sub-address" className={labelClass}>
            Street address
          </label>
          <input
            id="sub-address"
            name="street-address"
            required
            type="text"
            autoComplete="street-address"
            className={fieldClass}
            value={formData.address}
            onChange={(e) => update({ address: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div>
            <label htmlFor="sub-city" className={labelClass}>
              City
            </label>
            <input
              id="sub-city"
              name="city"
              required
              type="text"
              autoComplete="address-level2"
              className={fieldClass}
              value={formData.city}
              onChange={(e) => update({ city: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sub-state" className={labelClass}>
              State
            </label>
            <select
              id="sub-state"
              name="state"
              required
              autoComplete="address-level1"
              className={fieldClass}
              value={formData.state}
              onChange={(e) => update({ state: e.target.value })}
            >
              <option value="">Select a state</option>
              {US_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} &ndash; {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sub-zip" className={labelClass}>
              Zip code
            </label>
            <input
              id="sub-zip"
              name="postal-code"
              required
              type="text"
              inputMode="numeric"
              pattern="\d{5}"
              maxLength={5}
              autoComplete="postal-code"
              title="Enter a 5-digit zip code"
              className={fieldClass}
              value={formData.zip}
              onChange={(e) => update({ zip: e.target.value.replace(/\D/g, '') })}
            />
          </div>
        </div>

        <div>
          <label htmlFor="sub-description" className={labelClass}>
            Description
          </label>
          <textarea
            id="sub-description"
            name="description"
            required
            rows={4}
            className={fieldClass}
            placeholder="What services are offered, who they are for, and anything else people with MS should know."
            value={formData.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </div>

        {status === 'error' && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            We could not submit that. Your entry was saved locally &mdash; please try again, or email us at{' '}
            <a href={`mailto:${SITE_EMAIL}`} className="underline">
              {SITE_EMAIL}
            </a>
            .
          </p>
        )}

        <p className="text-xs leading-relaxed text-stone-500">
          Submissions are reviewed by a moderator before they appear on the map. We use your email only to follow up on
          this listing.
        </p>

        <button
          type="submit"
          disabled={status === 'sending'}
          className="w-full rounded-xl bg-stone-900 py-4 text-xs font-bold uppercase tracking-wider text-white shadow-lg transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {status === 'sending' ? 'Submitting…' : 'Submit for approval'}
        </button>
      </form>
    </div>
  );
};

export default SubmissionForm;
