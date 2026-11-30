import { useEffect, useRef, useState } from 'react';
import { CameraIcon } from './Icons';

const PANEL_COPY = {
  en: {
    heading: (modeTitle) => `Camera & Image (${modeTitle})`,
    note: 'Camera is used only when you press Start Camera to capture a single frame. Without an AI vision key, SVARASIGHT runs local OCR only and never fabricates unseen objects.',
    questionLabel: 'Optional question about this image',
    questionPlaceholder: 'e.g., What is the total? / Which bus number is shown?',
    uploadBtn: 'Upload Image',
    startCamera: 'Start Camera',
    captureBtn: 'Capture & Analyze',
    closeCamera: 'Close Camera',
    cameraUnsupported: 'Camera capture is not supported in this browser. Please upload an image file instead.',
    cameraDenied: (msg) => `Camera permission was denied or unavailable (${msg}). You can still upload an image file.`,
    activeImageLabel: 'Active Image:',
    followUpReady: 'Follow-up ready',
  },
  hi: {
    heading: (modeTitle) => `कैमरा और छवि (${modeTitle})`,
    note: 'कैमरा केवल तब उपयोग होता है जब आप कैमरा शुरू करें दबाते हैं। AI विज़न कुंजी के बिना, SVARASIGHT केवल स्थानीय OCR चलाता है और अनदेखी वस्तुओं का अनुमान नहीं लगाता।',
    questionLabel: 'इस छवि के बारे में वैकल्पिक प्रश्न',
    questionPlaceholder: 'जैसे: कुल राशि क्या है? / कौन सा बस नंबर लिखा है?',
    uploadBtn: 'फ़ोटो अपलोड करें',
    startCamera: 'कैमरा शुरू करें',
    captureBtn: 'कैप्चर और विश्लेषण करें',
    closeCamera: 'कैमरा बंद करें',
    cameraUnsupported: 'इस ब्राउज़र में कैमरा समर्थित नहीं है। कृपया छवि फ़ाइल अपलोड करें।',
    cameraDenied: (msg) => `कैमरा अनुमति अस्वीकृत या अनुपलब्ध (${msg})। आप फ़ाइल अपलोड कर सकते हैं।`,
    activeImageLabel: 'सक्रिय छवि:',
    followUpReady: 'अनुवर्ती प्रश्न तैयार',
  },
  kn: {
    heading: (modeTitle) => `ಕ್ಯಾಮೆರಾ ಮತ್ತು ಚಿತ್ರ (${modeTitle})`,
    note: 'ನೀವು ಕ್ಯಾಮೆರಾ ಪ್ರಾರಂಭಿಸಿ ಒತ್ತಿದಾಗ ಮಾತ್ರ ಕ್ಯಾಮೆರಾ ಬಳಸಲಾಗುತ್ತದೆ. AI ವಿಷನ್ ಕೀ ಇಲ್ಲದೆ, SVARASIGHT ಸ್ಥಳೀಯ OCR ಮಾತ್ರ ನಡೆಸುತ್ತದೆ.',
    questionLabel: 'ಈ ಚಿತ್ರದ ಬಗ್ಗೆ ಐಚ್ಛಿಕ ಪ್ರಶ್ನೆ',
    questionPlaceholder: 'ಉದಾ: ಒಟ್ಟು ಮೊತ್ತ ಎಷ್ಟು? / ಯಾವ ಬಸ್ ಸಂಖ್ಯೆ ಕಾಣುತ್ತಿದೆ?',
    uploadBtn: 'ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    startCamera: 'ಕ್ಯಾಮೆರಾ ಪ್ರಾರಂಭಿಸಿ',
    captureBtn: 'ಸೆರೆಹಿಡಿಯಿರಿ ಮತ್ತು ವಿಶ್ಲೇಷಿಸಿ',
    closeCamera: 'ಕ್ಯಾಮೆರಾ ಮುಚ್ಚಿ',
    cameraUnsupported: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಕ್ಯಾಮೆರಾ ಬೆಂಬಲಿತವಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಚಿತ್ರವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.',
    cameraDenied: (msg) => `ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ (${msg}). ನೀವು ಚಿತ್ರವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಬಹುದು.`,
    activeImageLabel: 'ಸಕ್ರಿಯ ಚಿತ್ರ:',
    followUpReady: 'ಮುಂದಿನ ಪ್ರಶ್ನೆಗೆ ಸಿದ್ಧ',
  },
};

export function CameraVisionPanel({ activeMode, language = 'en', onUploadImage, isBusy, activeImage }) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [question, setQuestion] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileRef = useRef(null);

  const t = PANEL_COPY[language] || PANEL_COPY.en;

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t.cameraUnsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch (err) {
      setCameraError(t.cameraDenied(err.message || 'error'));
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          const file = new File([blob], 'camera-capture.jpg', { type: 'image/jpeg' });
          onUploadImage(file, question);
          stopCamera();
        }
      },
      'image/jpeg',
      0.9
    );
  };

  return (
    <div className="tool-panel" aria-labelledby="camera-panel-heading">
      <h3 id="camera-panel-heading" className="tool-title">
        {t.heading(activeMode.title)}
      </h3>
      <p className="tool-note">{t.note}</p>

      <label htmlFor="vision-question-input" className="tool-label">
        {t.questionLabel}
      </label>
      <input
        id="vision-question-input"
        type="text"
        className="prompt-input"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder={t.questionPlaceholder}
      />

      <div className="tool-actions">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onUploadImage(file, question);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          className="btn-primary"
          onClick={() => fileRef.current?.click()}
          disabled={isBusy}
        >
          <CameraIcon />
          <span>{t.uploadBtn}</span>
        </button>

        {!cameraActive ? (
          <button type="button" className="btn-secondary" onClick={startCamera} disabled={isBusy}>
            <span>{t.startCamera}</span>
          </button>
        ) : (
          <>
            <button type="button" className="btn-primary" onClick={captureFrame} disabled={isBusy}>
              <span>{t.captureBtn}</span>
            </button>
            <button type="button" className="btn-secondary" onClick={stopCamera}>
              <span>{t.closeCamera}</span>
            </button>
          </>
        )}
      </div>

      {cameraError && (
        <div className="error-box" role="alert">
          {cameraError}
        </div>
      )}

      {cameraActive && (
        <div className="camera-preview-wrap">
          <video ref={videoRef} autoPlay playsInline muted className="camera-preview" />
        </div>
      )}

      {activeImage?.previewUrl && !cameraActive && (
        <div className="safety-result" aria-live="polite">
          <div className="turn-meta">
            <strong>{t.activeImageLabel} {activeImage.filename}</strong>
            <span className="source-badge">{t.followUpReady}</span>
          </div>
          <img
            src={activeImage.previewUrl}
            alt={`Uploaded ${activeImage.filename}`}
            className="camera-preview"
            style={{ maxWidth: '280px', borderRadius: '10px', marginTop: '0.5rem' }}
          />
        </div>
      )}
    </div>
  );
}
