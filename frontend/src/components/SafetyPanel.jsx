import { useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { analyzeSafety, analyzeSafetyImage } from '../services/api';
import { CameraIcon, SpeakerIcon } from './Icons';

const SAFETY_COPY = {
  en: {
    title: 'ScamShield — Digital Safety',
    note: 'Paste, speak, or upload a screenshot of a suspicious SMS, WhatsApp message, or payment prompt. This highlights warning indicators and NEVER guarantees a message is safe.',
    placeholder: 'Paste or dictate suspicious SMS, OTP request, or link…',
    analyzeBtn: 'Check Message',
    uploadScreenshot: 'Upload Screenshot',
    screenshotSelected: (name) => `Selected screenshot ${name}. Checking for scam indicators.`,
    analyzingBtn: 'Checking…',
    readMsgBtn: 'Read Message',
    riskLabel: 'Risk Level',
  },
  hi: {
    title: 'स्कैम शील्ड — डिजिटल सुरक्षा',
    note: 'संदिग्ध SMS, WhatsApp संदेश या भुगतान संदेश पेस्ट करें, बोलें या स्क्रीनशॉट अपलोड करें। यह चेतावनी संकेत दिखाता है और कभी भी सुरक्षित होने की गारंटी नहीं देता।',
    placeholder: 'संदिग्ध SMS, OTP अनुरोध या लिंक यहाँ लिखें…',
    analyzeBtn: 'संदेश जांचें',
    uploadScreenshot: 'स्क्रीनशॉट अपलोड करें',
    screenshotSelected: (name) => `स्क्रीनशॉट ${name} चुना गया। स्कैम संकेत जांच रहा हूँ।`,
    analyzingBtn: 'जांच हो रही है…',
    readMsgBtn: 'संदेश सुनें',
    riskLabel: 'जोखिम स्तर',
  },
};

export const SafetyPanel = forwardRef(function SafetyPanel(
  { language, initialMessage = '', onSpeak, onAnalysisComplete },
  ref
) {
  const [messageText, setMessageText] = useState(initialMessage);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  const t = SAFETY_COPY[language] || SAFETY_COPY.en;

  const runAnalysis = useCallback(
    async (textToCheck) => {
      const cleaned = (textToCheck || '').trim();
      if (!cleaned) return;
      setMessageText(cleaned);
      setLoading(true);
      setError('');
      try {
        const data = await analyzeSafety({ message: cleaned, language });
        setResult(data);
        onAnalysisComplete?.(data, cleaned);
        onSpeak?.(data.spoken_summary);
      } catch (err) {
        setError(err.message || 'Unable to analyze message.');
      } finally {
        setLoading(false);
      }
    },
    [language, onAnalysisComplete, onSpeak]
  );

  const runScreenshotAnalysis = useCallback(
    async (file) => {
      if (!file) return;
      setLoading(true);
      setError('');
      onSpeak?.(t.screenshotSelected(file.name));
      try {
        const data = await analyzeSafetyImage({ file, language });
        setResult(data);
        onAnalysisComplete?.(data, `[Screenshot: ${file.name}]`);
        onSpeak?.(data.spoken_summary);
      } catch (err) {
        setError(err.message || 'Unable to analyze screenshot.');
        onSpeak?.(err.message || 'Unable to analyze screenshot.');
      } finally {
        setLoading(false);
      }
    },
    [language, onAnalysisComplete, onSpeak, t]
  );

  useEffect(() => {
    if (initialMessage?.trim()) {
      runAnalysis(initialMessage);
    }
  }, [initialMessage, runAnalysis]);

  useImperativeHandle(
    ref,
    () => ({
      analyzeVoiceMessage: (text) => runAnalysis(text),
    }),
    [runAnalysis]
  );

  return (
    <div className="tool-panel" aria-labelledby="safety-panel-heading">
      <h3 id="safety-panel-heading" className="tool-title">
        {t.title}
      </h3>
      <p className="tool-note">{t.note}</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runAnalysis(messageText);
        }}
        className="tool-form"
      >
        <label htmlFor="safety-message-input" className="sr-only">
          {t.placeholder}
        </label>
        <textarea
          id="safety-message-input"
          rows={3}
          className="prompt-input"
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          placeholder={t.placeholder}
        />
        <div className="tool-actions">
          <button type="submit" className="btn-primary" disabled={loading || !messageText.trim()}>
            {loading ? t.analyzingBtn : t.analyzeBtn}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                runScreenshotAnalysis(file);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            className="btn-secondary"
            disabled={loading}
            onClick={() => fileRef.current?.click()}
          >
            <CameraIcon />
            <span>{t.uploadScreenshot}</span>
          </button>
          {messageText.trim() && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onSpeak?.(messageText.trim())}
            >
              <SpeakerIcon />
              <span>{t.readMsgBtn}</span>
            </button>
          )}
        </div>
      </form>

      {error && (
        <div className="error-box" role="alert">
          {error}
        </div>
      )}

      {result && (
        <div className="safety-result" aria-live="polite">
          <div className="turn-meta">
            <strong>
              {result.risk_level === 'HIGH RISK' ? '⚠ ' : result.risk_level === 'SUSPICIOUS' ? '⚡ ' : 'ℹ '}
              {t.riskLabel}: {result.risk_level.replaceAll('_', ' ').toUpperCase()}
            </strong>
            <span className="source-badge">{result.response_source}</span>
          </div>
          <ul className="turn-details">
            {result.indicators.map((ind, idx) => (
              <li key={idx}>{ind}</li>
            ))}
          </ul>
          <p className="turn-disclaimer">{result.disclaimer}</p>
        </div>
      )}
    </div>
  );
});
