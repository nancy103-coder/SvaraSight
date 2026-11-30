import { useEffect, useRef, useState } from 'react';

const SOUND_COPY = {
  en: {
    title: 'Experimental Sound Level Awareness',
    note: 'Uses local browser Web Audio processing to show real-time ambient sound energy. Audio stays on your device and is never recorded or sent to a server.',
    limitLabel: 'Limitation:',
    limitText: 'This experimental meter cannot classify specific sounds or reliably detect emergencies, sirens, or hazards.',
    startBtn: 'Start Sound Monitoring',
    stopBtn: 'Stop Immediately',
    startedSpeech: 'Experimental sound level awareness started. No audio is recorded or uploaded.',
    unsupported: 'Web Audio API is not supported in this browser.',
    micDenied: (msg) => `Microphone access denied or unavailable: ${msg}`,
    activityLabel: 'Ambient Sound Activity:',
    loud: 'Loud ambient sound',
    moderate: 'Moderate sound',
    quiet: 'Quiet',
  },
  hi: {
    title: 'प्रायोगिक ध्वनि स्तर जागरूकता',
    note: 'यह रीयल-टाइम परिवेश ध्वनि ऊर्जा दिखाने के लिए स्थानीय ब्राउज़र Web Audio का उपयोग करता है। ऑडियो आपके डिवाइस पर ही रहता है और कभी रिकॉर्ड या सर्वर पर नहीं भेजा जाता।',
    limitLabel: 'सीमा:',
    limitText: 'यह प्रायोगिक मीटर विशिष्ट ध्वनियों की पहचान नहीं कर सकता और न ही आपात स्थिति या सायरन का पता लगा सकता है।',
    startBtn: 'ध्वनि निगरानी शुरू करें',
    stopBtn: 'तुरंत रोकें',
    startedSpeech: 'प्रायोगिक ध्वनि स्तर जागरूकता शुरू हो गई है। कोई ऑडियो रिकॉर्ड या अपलोड नहीं होता।',
    unsupported: 'इस ब्राउज़र में Web Audio API समर्थित नहीं है।',
    micDenied: (msg) => `माइक्रोफ़ोन अनुमति अस्वीकार या अनुपलब्ध: ${msg}`,
    activityLabel: 'परिवेश ध्वनि गतिविधि:',
    loud: 'तेज़ परिवेश ध्वनि',
    moderate: 'मध्यम ध्वनि',
    quiet: 'शांत',
  },
  kn: {
    title: 'ಪ್ರಾಯೋಗಿಕ ಶಬ್ದ ಮಟ್ಟದ ಜಾಗೃತಿ',
    note: 'ನೈಜ-ಸಮಯದ ಸುತ್ತಮುತ್ತಲಿನ ಶಬ್ದ ಮಟ್ಟವನ್ನು ತೋರಿಸಲು ಸ್ಥಳೀಯ ಬ್ರೌಸರ್ Web Audio ಬಳಸುತ್ತದೆ. ಆಡಿಯೋ ನಿಮ್ಮ ಸಾಧನದಲ್ಲೇ ಉಳಿಯುತ್ತದೆ ಮತ್ತು ಎಂದಿಗೂ ರೆಕಾರ್ಡ್ ಅಥವಾ ಸರ್ವರ್‌ಗೆ ಕಳುಹಿಸಲಾಗುವುದಿಲ್ಲ.',
    limitLabel: 'ಮಿತಿ:',
    limitText: 'ಈ ಪ್ರಾಯೋಗಿಕ ಮೀಟರ್ ನಿರ್ದಿಷ್ಟ ಶಬ್ದಗಳನ್ನು ವರ್ಗೀಕರಿಸಲು ಅಥವಾ ತುರ್ತು ಸೈರನ್‌ಗಳನ್ನು ಗುರುತಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.',
    startBtn: 'ಶಬ್ದ ಮೇಲ್ವಿಚಾರಣೆ ಪ್ರಾರಂಭಿಸಿ',
    stopBtn: 'ತಕ್ಷಣ ನಿಲ್ಲಿಸಿ',
    startedSpeech: 'ಪ್ರಾಯೋಗಿಕ ಶಬ್ದ ಮಟ್ಟದ ಜಾಗೃತಿ ಪ್ರಾರಂಭವಾಗಿದೆ. ಯಾವುದೇ ಆಡಿಯೋ ರೆಕಾರ್ಡ್ ಅಥವಾ ಅಪ್‌ಲೋಡ್ ಆಗುವುದಿಲ್ಲ.',
    unsupported: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ Web Audio API ಬೆಂಬಲಿತವಾಗಿಲ್ಲ.',
    micDenied: (msg) => `ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ ಅಥವಾ ಲಭ್ಯವಿಲ್ಲ: ${msg}`,
    activityLabel: 'ಸುತ್ತಮುತ್ತಲಿನ ಶಬ್ದ ಚಟುವಟಿಕೆ:',
    loud: 'ಹೆಚ್ಚಿನ ಶಬ್ದ',
    moderate: 'ಮಧ್ಯಮ ಶಬ್ದ',
    quiet: 'ಶಾಂತ',
  },
};

export function SoundAwarenessPanel({ language = 'en', onSpeak }) {
  const [active, setActive] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const t = SOUND_COPY[language] || SOUND_COPY.en;

  const audioCtxRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const stopMonitoring = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close?.().catch(() => {});
    streamRef.current = null;
    audioCtxRef.current = null;
    setActive(false);
    setLevel(0);
  };

  useEffect(() => {
    return () => stopMonitoring();
  }, []);

  const startMonitoring = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || !(window.AudioContext || window.webkitAudioContext)) {
      setError(t.unsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioCtx();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = audioCtx;
      setActive(true);
      onSpeak?.(t.startedSpeech);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((acc, v) => acc + v, 0) / dataArray.length;
        setLevel(Math.min(100, Math.round((avg / 128) * 100)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      setError(t.micDenied(err.message || 'error'));
    }
  };

  return (
    <div className="tool-panel" aria-labelledby="sound-panel-heading">
      <h3 id="sound-panel-heading" className="tool-title">
        {t.title}
      </h3>
      <p className="tool-note">
        {t.note} <strong>{t.limitLabel}</strong> {t.limitText}
      </p>

      <div className="tool-actions">
        {!active ? (
          <button type="button" className="btn-primary" onClick={startMonitoring}>
            {t.startBtn}
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={stopMonitoring}>
            {t.stopBtn}
          </button>
        )}
      </div>

      {error && (
        <div className="error-box" role="alert">
          {error}
        </div>
      )}

      {active && (
        <div className="sound-meter-wrap" role="status" aria-live="polite">
          <div>
            {t.activityLabel} <strong>{level}%</strong> ({level > 55 ? t.loud : level > 20 ? t.moderate : t.quiet})
          </div>
          <div className="sound-meter-track" aria-hidden="true">
            <div className="sound-meter-fill" style={{ width: `${level}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}
