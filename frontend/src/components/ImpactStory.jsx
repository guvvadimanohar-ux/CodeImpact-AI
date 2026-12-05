import { useEffect, useRef, useState } from 'react';
import ImpactPreview from './ImpactPreview';

const chapters = [
  { title: 'Edit a function', detail: 'Choose one function and propose a change.' },
  { title: 'Trace the impact', detail: 'See which callers could be affected.' },
  { title: 'Find tests to run', detail: 'Use the call path to prioritize your checks.' },
];

const scrollQuery = '(min-width: 821px) and (min-height: 570px) and (prefers-reduced-motion: no-preference)';

function chapterCenter(card) {
  const { top, height } = card.getBoundingClientRect();
  return top + height / 2;
}

function readingLine(preview) {
  const inset = Number.parseFloat(window.getComputedStyle(preview).top) || 76;
  return Math.min(window.innerHeight * .84, inset + preview.offsetHeight * .84);
}

export default function ImpactStory({ children }) {
  const story = useRef(null);
  const cards = useRef([]);
  const preview = useRef(null);
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const container = story.current;
    const scrollEnabled = window.matchMedia(scrollQuery);
    let frame = null;

    function update() {
      frame = null;
      if (!scrollEnabled.matches || !preview.current) {
        container.style.removeProperty('--story-progress');
        return;
      }
      const positions = cards.current.filter(Boolean).map(chapterCenter);
      if (positions.length !== chapters.length) return;
      const first = positions[0];
      const last = positions.at(-1);
      const activationLine = readingLine(preview.current);
      if (last <= first) return;
      const progress = Math.max(0, Math.min(1, (activationLine - first) / (last - first)));
      container.style.setProperty('--story-progress', progress.toFixed(3));
      const active = positions.findLastIndex(top => top <= activationLine);
      setStage(Math.max(0, active));
    }

    function schedule() {
      if (frame === null) frame = window.requestAnimationFrame(update);
    }

    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    scrollEnabled.addEventListener('change', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      scrollEnabled.removeEventListener('change', schedule);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, []);

  function selectStage(index) {
    setStage(index);
    const card = cards.current[index];
    if (card && preview.current && window.matchMedia(scrollQuery).matches) {
      window.scrollTo({
        top: window.scrollY + chapterCenter(card) - readingLine(preview.current) + 1,
        behavior: 'smooth',
      });
    }
  }

  return (
    <section className="hero impact-story" ref={story} aria-label="How CodeImpact works">
      {children}
      <div className="story-preview" ref={preview}>
        <ImpactPreview stage={stage} />
        <div className="story-progress" aria-hidden="true"><span /></div>
      </div>
      <ol className="story-chapters">
        {chapters.map(({ title, detail }, index) => (
          <li key={title} ref={node => { cards.current[index] = node; }}
            aria-current={stage === index ? 'step' : undefined}>
            <button type="button" className="story-chapter" onClick={() => selectStage(index)} aria-pressed={stage === index}>
              <strong>{title}</strong>
              <span className="story-detail">{detail}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
