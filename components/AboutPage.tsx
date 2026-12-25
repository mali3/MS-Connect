import React from 'react';
import { SITE_NAME } from '../seo';

interface AboutPageProps {
  onNavigateToResources: () => void;
}

const AboutPage: React.FC<AboutPageProps> = ({ onNavigateToResources }) => {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <header className="mb-8 text-center sm:mb-10">
        <h1 className="text-3xl font-extrabold tracking-tight text-brand-800 sm:text-4xl">
          About {SITE_NAME}
        </h1>
        <p className="mt-3 text-balance text-base font-medium text-accent-600 sm:text-lg">
          Helping families navigate MS, together.
        </p>
      </header>

      <div className="overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-sm">
        <section
          aria-labelledby="meet-zyva-heading"
          className="flex flex-col items-center gap-6 border-b border-brand-200/80 bg-mist p-6 text-center sm:flex-row sm:items-center sm:gap-8 sm:p-9 sm:text-left"
        >
          <div className="aspect-[4/5] w-44 shrink-0 overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-xs sm:w-48">
            <img
              src="/images/zyva-founder.webp"
              alt="Zyva, founder of Connect MS"
              width={360}
              height={450}
              loading="eager"
              decoding="async"
              className="h-full w-full object-cover object-top"
            />
          </div>

          <div className="min-w-0 flex-1">
            <h2
              id="meet-zyva-heading"
              className="text-xs font-bold uppercase tracking-[0.14em] text-brand-600"
            >
              Meet Zyva
            </h2>
            <p className="mt-2 text-2xl font-extrabold tracking-tight text-brand-800 sm:text-3xl">
              Zyva
            </p>
            <p className="mt-1 text-sm font-semibold text-muted sm:text-base">
              Founder &amp; Project Lead, Connect MS
            </p>
            <p className="mx-auto mt-4 max-w-prose text-base leading-relaxed text-charcoal sm:mx-0">
              Zyva founded and developed Connect MS as a student-led community initiative inspired by
              her experiences with the MS community and her desire to make information, resources,
              and support more accessible.
            </p>
          </div>
        </section>

        <article aria-labelledby="my-story-heading" className="p-6 sm:p-10">
          <h2
            id="my-story-heading"
            className="text-xl font-extrabold tracking-tight text-brand-800 sm:text-2xl"
          >
            My Story
          </h2>
          <div aria-hidden="true" className="mt-3 h-0.5 w-10 bg-accent-600" />

          <div className="mt-6 max-w-[65ch] space-y-5 text-base leading-[1.75] text-charcoal sm:text-[1.0625rem]">
            <p>
              When I was in first grade, someone close to me was diagnosed with multiple sclerosis
              (MS). At the time, I didn&apos;t fully understand what the diagnosis meant, but as I
              grew older, I wanted to better understand what it meant for someone I loved.
            </p>
            <p>
              As I learned more about MS and began listening to people share their experiences, I
              gained a much deeper understanding of what it meant to live with the disease. I saw
              how differently MS affected each person, how it could change someone&apos;s everyday
              life, and how those changes extended beyond the individual to their families and loved
              ones.
            </p>
            <p>
              What stayed with me was not only the challenges people faced, but also the resilience
              they showed and the way they supported one another. I found myself wanting to do
              something to help. One challenge I kept coming back to was something that seemed
              simple but could make an already difficult journey even harder: finding the right
              information and resources.
            </p>
            <p>
              There are many organizations doing incredible work to support people with MS, but
              information about specialists, rehabilitation centers, support groups, treatment
              options, and clinical trials is often scattered across different websites. Finding
              that information shouldn&apos;t be another source of stress for someone who is already
              navigating life with a chronic illness.
            </p>
            <p>
              That&apos;s why I created Connect MS. I wanted to bring these resources together in
              one accessible platform where people could explore what is available near them and
              learn about options they may not have known existed. What began as a personal desire
              to help became an opportunity to create something meaningful that could help others,
              too.
            </p>
            <p>
              Whether you&apos;re newly diagnosed, have been living with MS for years, or are
              supporting someone you love, I hope Connect MS makes it easier to find the
              information, resources, and support you need. While I can&apos;t take away the
              challenges that come with MS, I hope I can make the journey a little less overwhelming
              and remind you that you don&apos;t have to navigate it alone.
            </p>
          </div>
        </article>

        <section
          aria-label="Explore MS resources"
          className="border-t border-brand-200/80 bg-mist px-6 py-8 text-center sm:px-10 sm:py-9"
        >
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-charcoal sm:text-base">
            Connect MS is a free, student-led community initiative founded, developed, and led by
            Zyva.
          </p>
          <button
            type="button"
            onClick={onNavigateToResources}
            className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-600 px-7 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-700 sm:text-base"
          >
            Find MS Resources
            <svg
              className="h-4 w-4 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="2.4"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </button>
        </section>
      </div>
    </div>
  );
};

export default AboutPage;
