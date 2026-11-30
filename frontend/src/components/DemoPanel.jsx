import { useEffect, useState } from 'react';
import { DEMO_SCENARIOS } from '../data/demoScenarios';
import { SpeakerIcon } from './Icons';

const DEMO_UI = {
  en: {
    title: 'Guided Hackathon Demo',
    speakStep: 'Speak This Step',
    prev: 'Previous',
    next: 'Next',
    reset: 'Reset Demo',
    badge: 'DEMO SAMPLE',
    stepLabel: (s, total) => `Step ${s} of ${total}`,
  },
  hi: {
    title: 'निर्देशित हैकाथॉन डेमो',
    speakStep: 'यह चरण सुनें',
    prev: 'पिछला',
    next: 'अगला',
    reset: 'डेमो रीसेट करें',
    badge: 'डेमो नमूना',
    stepLabel: (s, total) => `चरण ${s} / ${total}`,
  },
  kn: {
    title: 'ಮಾರ್ಗದರ್ಶಿತ ಹ್ಯಾಕಥಾನ್ ಡೆಮೊ',
    speakStep: 'ಈ ಹಂತವನ್ನು ಕೇಳಿ',
    prev: 'ಹಿಂದಿನದು',
    next: 'ಮುಂದಿನದು',
    reset: 'ಡೆಮೊ ಮರುಹೊಂದಿಸಿ',
    badge: 'ಡೆಮೊ ಮಾದರಿ',
    stepLabel: (s, total) => `ಹಂತ ${s} / ${total}`,
  },
};

export function DemoPanel({ language = 'en', banner, onSpeak }) {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);

  const t = DEMO_UI[language] || DEMO_UI.en;
  const scenario = DEMO_SCENARIOS[scenarioIdx] || DEMO_SCENARIOS[0];
  const step = scenario.steps[stepIdx] || scenario.steps[0];
  const stepTitle = step.title[language] || step.title.en;
  const stepSpoken = step.spoken[language] || step.spoken.en;

  useEffect(() => {
    onSpeak?.(stepSpoken);
  }, [scenarioIdx, stepIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleNext = () => {
    if (stepIdx + 1 < scenario.steps.length) {
      setStepIdx(stepIdx + 1);
    } else {
      const nextScenario = (scenarioIdx + 1) % DEMO_SCENARIOS.length;
      setScenarioIdx(nextScenario);
      setStepIdx(0);
    }
  };

  const handlePrev = () => {
    if (stepIdx > 0) {
      setStepIdx(stepIdx - 1);
    } else {
      const prevScenario = (scenarioIdx - 1 + DEMO_SCENARIOS.length) % DEMO_SCENARIOS.length;
      setScenarioIdx(prevScenario);
      setStepIdx(0);
    }
  };

  return (
    <div className="tool-panel" aria-labelledby="demo-panel-heading">
      <h3 id="demo-panel-heading" className="tool-title">
        {t.title}
      </h3>
      <p className="turn-disclaimer" role="note">
        {banner}
      </p>

      <div className="tool-actions" role="group" aria-label="Demo scenarios">
        {DEMO_SCENARIOS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            className="btn-secondary"
            aria-pressed={idx === scenarioIdx}
            onClick={() => {
              setScenarioIdx(idx);
              setStepIdx(0);
            }}
          >
            {item.title[language] || item.title.en}
          </button>
        ))}
      </div>

      <div className="form-step-badge">{t.stepLabel(stepIdx + 1, scenario.steps.length)}</div>

      <div className="safety-result" aria-live="polite">
        <div className="turn-meta">
          <strong>{stepTitle}</strong>
          <span className="source-badge">{t.badge}</span>
        </div>
        <p className="turn-text">{stepSpoken}</p>
        {step.details?.length > 0 && (
          <ul className="turn-details">
            {step.details.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="tool-actions">
        <button type="button" className="btn-secondary" onClick={handlePrev}>
          {t.prev}
        </button>
        <button type="button" className="btn-primary" onClick={handleNext}>
          {t.next}
        </button>
        <button type="button" className="btn-secondary" onClick={() => onSpeak?.(stepSpoken)}>
          <SpeakerIcon />
          <span>{t.speakStep}</span>
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            setScenarioIdx(0);
            setStepIdx(0);
          }}
        >
          {t.reset}
        </button>
      </div>
    </div>
  );
}
