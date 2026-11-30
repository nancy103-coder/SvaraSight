import { forwardRef, useImperativeHandle } from 'react';
import { useGuidedForm } from '../hooks/useGuidedForm';

const FORM_COPY = {
  en: {
    title: 'Voice Form Assistant',
    note: 'Speak or type one answer at a time. Answers stay in this browser session and are never submitted to external websites.',
    saveNext: 'Save & Next',
    reviewTitle: 'Review & Confirm Answers',
    doneTitle: 'Form Completed (Local Session Only)',
    correctBtn: 'Correct',
    confirmBtn: 'Confirm Form',
    resetBtn: 'Start New Form',
  },
  hi: {
    title: 'वॉइस फॉर्म सहायक',
    note: 'एक समय में एक उत्तर बोलें या लिखें। उत्तर केवल इस ब्राउज़र सत्र में रहते हैं और किसी बाहरी वेबसाइट पर नहीं भेजे जाते।',
    saveNext: 'सहेजें और आगे बढ़ें',
    reviewTitle: 'उत्तर जांचें और पुष्टि करें',
    doneTitle: 'फॉर्म पूरा हुआ (केवल स्थानीय सत्र)',
    correctBtn: 'सुधारें',
    confirmBtn: 'फॉर्म की पुष्टि करें',
    resetBtn: 'नया फॉर्म शुरू करें',
  },
  kn: {
    title: 'ಧ್ವನಿ ಫಾರ್ಮ್ ಸಹಾಯಕ',
    note: 'ಒಮ್ಮೆಗೆ ಒಂದು ಉತ್ತರವನ್ನು ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ. ಉತ್ತರಗಳು ಈ ಬ್ರೌಸರ್ ಸೆಷನ್‌ನಲ್ಲಿ ಮಾತ್ರ ಉಳಿಯುತ್ತವೆ.',
    saveNext: 'ಉಳಿಸಿ ಮತ್ತು ಮುಂದುವರಿಯಿರಿ',
    reviewTitle: 'ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ದೃಢೀಕರಿಸಿ',
    doneTitle: 'ಫಾರ್ಮ್ ಪೂರ್ಣಗೊಂಡಿದೆ (ಸ್ಥಳೀಯ ಸೆಷನ್ ಮಾತ್ರ)',
    correctBtn: 'ತಿದ್ದುಪಡಿ',
    confirmBtn: 'ಫಾರ್ಮ್ ದೃಢೀಕರಿಸಿ',
    resetBtn: 'ಹೊಸ ಫಾರ್ಮ್ ಪ್ರಾರಂಭಿಸಿ',
  },
};

export const VoiceFormPanel = forwardRef(function VoiceFormPanel({ language = 'en', onSpeak }, ref) {
  const form = useGuidedForm(language);
  const t = FORM_COPY[language] || FORM_COPY.en;
  const currentField = form.fields[form.step];

  useImperativeHandle(
    ref,
    () => ({
      handleVoiceInput: (text) => {
        const result = form.applyAnswer(text);
        if (result?.spoken) onSpeak?.(result.spoken);
        return result?.spoken;
      },
      restart: () => {
        form.begin();
      },
    }),
    [form, onSpeak]
  );

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.draft.trim()) return;
    const result = form.applyAnswer(form.draft);
    if (result?.spoken) onSpeak?.(result.spoken);
  };

  const handleConfirm = () => {
    const result = form.applyAnswer('confirm');
    if (result?.spoken) onSpeak?.(result.spoken);
  };

  const handleReset = () => {
    form.begin();
    onSpeak?.(form.fields[0].prompt);
  };

  return (
    <div className="tool-panel" aria-labelledby="voice-form-heading">
      <h3 id="voice-form-heading" className="tool-title">
        {t.title}
      </h3>
      <p className="tool-note">{t.note}</p>

      <div
        className="sound-meter-track"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={form.fields.length}
        aria-valuenow={form.progressValue}
        aria-valuetext={form.progressLabel}
      >
        <div
          className="sound-meter-fill"
          style={{ width: `${(form.progressValue / form.fields.length) * 100}%` }}
        />
      </div>
      <span className="form-step-badge">{form.progressLabel}</span>

      {form.phase === 'asking' && currentField && (
        <form onSubmit={handleSave} className="tool-form">
          <p className="tool-question">{currentField.prompt}</p>
          <div className="prompt-input-row">
            <label htmlFor="voice-form-input" className="sr-only">
              {currentField.label}
            </label>
            <input
              id="voice-form-input"
              type="text"
              className="prompt-input"
              value={form.draft}
              onChange={(e) => form.setDraft(e.target.value)}
              placeholder={currentField.label}
            />
            <button type="submit" className="btn-primary" disabled={!form.draft.trim()}>
              {t.saveNext}
            </button>
          </div>
        </form>
      )}

      {form.phase !== 'asking' && (
        <div className="form-review" aria-live="polite">
          <h4>{form.phase === 'done' ? t.doneTitle : t.reviewTitle}</h4>
          <ul className="review-list">
            {form.fields.map((field, idx) => (
              <li key={field.key} className="review-item">
                <span>
                  <strong>{field.label}:</strong> {form.values[field.key]}
                </span>
                {form.phase === 'review' && (
                  <button
                    type="button"
                    className="btn-inline-speak"
                    onClick={() => {
                      form.editField(idx);
                      onSpeak?.(`${field.prompt}`);
                    }}
                  >
                    {t.correctBtn}
                  </button>
                )}
              </li>
            ))}
          </ul>

          <div className="tool-actions">
            {form.phase === 'review' && (
              <button type="button" className="btn-primary" onClick={handleConfirm}>
                {t.confirmBtn}
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={handleReset}>
              {t.resetBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
