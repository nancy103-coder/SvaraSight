import { useCallback, useEffect, useImperativeHandle, useState, forwardRef } from 'react';
import { analyzeSafety } from '../services/api';
import { SpeakerIcon } from './Icons';

const SAFETY_COPY = {
  en: {
    title: 'Scam Shield — Digital Safety',
    note: 'Paste or speak a suspicious SMS, WhatsApp message, email, or payment prompt. This highlights common scam indicators and is NOT a definitive security verification.',
    placeholder: 'Paste or dictate suspicious SMS, OTP request, or link…',
    analyzeBtn: 'Check Message',
    analyzingBtn: 'Checking…',
    readMsgBtn: 'Read Message',
    riskLabel: 'Risk Signal',
  },
  hi: {
    title: 'स्कैम शील्ड — डिजिटल सुरक्षा',
    note: 'संदिग्ध SMS, WhatsApp संदेश, ईमेल या भुगतान संदेश पेस्ट करें या बोलें। यह सामान्य धोखाधड़ी संकेत दिखाता है, पूर्ण सुरक्षा सत्यापन नहीं है।',
    placeholder: 'संदिग्ध SMS, OTP अनुरोध या लिंक यहाँ लिखें…',
    analyzeBtn: 'संदेश जांचें',
    analyzingBtn: 'जांच हो रही है…',
    readMsgBtn: 'संदेश सुनें',
    riskLabel: 'जोखिम संकेत',
  },
  kn: {
    title: 'ಸ್ಕ್ಯಾಮ್ ಶೀಲ್ಡ್ — ಡಿಜಿಟಲ್ ಸುರಕ್ಷತೆ',
    note: 'ಸಂಶಯಾಸ್ಪದ SMS, WhatsApp ಸಂದೇಶ, ಇಮೇಲ್ ಅಥವಾ ಪಾವತಿ ಸಂದೇಶವನ್ನು ಪೇಸ್ಟ್ ಮಾಡಿ ಅಥವಾ ಮಾತನಾಡಿ. ಇದು ಅಂತಿಮ ಭದ್ರತಾ ದೃಢೀಕರಣವಲ್ಲ.',
    placeholder: 'ಸಂಶಯಾಸ್ಪದ SMS, OTP ವಿನಂತಿ ಅಥವಾ ಲಿಂಕ್ ಇಲ್ಲಿ ಹಾಕಿ…',
    analyzeBtn: 'ಸಂದೇಶ ಪರಿಶೀಲಿಸಿ',
    analyzingBtn: 'ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…',
    readMsgBtn: 'ಸಂದೇಶ ಕೇಳಿ',
    riskLabel: 'ಅಪಾಯದ ಸೂಚನೆ',
  },
};

export const SafetyPanel = forwardRef(function SafetyPanel({ language, initialMessage = '', onSpeak }, ref) {
  const [messageText, setMessageText] = useState(initialMessage);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
        onSpeak?.(data.spoken_summary);
      } catch (err) {
        setError(err.message || 'Unable to analyze message.');
      } finally {
        setLoading(false);
      }
    },
    [language, onSpeak]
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
