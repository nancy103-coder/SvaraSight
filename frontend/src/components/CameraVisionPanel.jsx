import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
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
    cameraStarting: 'Starting camera, please hold steady.',
    cameraNotReady: 'Camera video stream is not ready yet. Please try again.',
    captureFailed: 'Could not capture an image from the camera. Please try again.',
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
    cameraStarting: 'कैमरा शुरू हो रहा है, कृपया स्थिर रहें।',
    cameraNotReady: 'कैमरा वीडियो स्ट्रीम अभी तैयार नहीं है। कृपया फिर प्रयास करें।',
    captureFailed: 'कैमरे से फ़ोटो कैप्चर नहीं हो सकी। कृपया फिर प्रयास करें।',
    activeImageLabel: 'सक्रिय छवि:',
    followUpReady: 'अनुवर्ती प्रश्न तैयार',
  },
};

export const CameraVisionPanel = forwardRef(function CameraVisionPanel(
  { activeMode, language = 'en', onUploadImage, onProgressSpeak, isBusy, activeImage },
  ref
) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [question, setQuestion] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileRef = useRef(null);
  const captureInFlightRef = useRef(false);
  const cameraStartPromiseRef = useRef(null);

  const t = PANEL_COPY[language] || PANEL_COPY.en;

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (cameraActive && streamRef.current && videoRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play?.().catch(() => {});
    }
  }, [cameraActive]);

  const waitForVideoReady = (timeoutMs = 8000) =>
    new Promise((resolve) => {
      const startedAt = Date.now();

      const checkReady = () => {
        const video = videoRef.current;
        if (video && streamRef.current && video.srcObject !== streamRef.current) {
          video.srcObject = streamRef.current;
          video.play?.().catch(() => {});
        }
        if (video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          resolve(true);
          return;
        }
        if (!streamRef.current || Date.now() - startedAt >= timeoutMs) {
          resolve(false);
          return;
        }
        window.requestAnimationFrame(checkReady);
      };

      window.requestAnimationFrame(checkReady);
    });

  const startCamera = async () => {
    if (streamRef.current) {
      setCameraActive(true);
      const ready = await waitForVideoReady();
      return ready
        ? { ok: true }
        : { ok: false, reason: 'not_ready', message: t.cameraNotReady };
    }
    if (cameraStartPromiseRef.current) {
      return cameraStartPromiseRef.current;
    }

    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t.cameraUnsupported);
      return { ok: false, reason: 'unsupported', message: t.cameraUnsupported };
    }

    const startPromise = (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        streamRef.current = stream;
        setCameraActive(true);

        const ready = await waitForVideoReady();
        if (!ready) {
          setCameraError(t.cameraNotReady);
          return { ok: false, reason: 'not_ready', message: t.cameraNotReady };
        }
        return { ok: true };
      } catch (err) {
        const msg = t.cameraDenied(err?.message || 'error');
        setCameraError(msg);
        return { ok: false, reason: 'permission_denied', message: msg };
      } finally {
        cameraStartPromiseRef.current = null;
      }
    })();

    cameraStartPromiseRef.current = startPromise;
    return startPromise;
  };

  const captureFrame = async () => {
    if (isBusy || captureInFlightRef.current) {
      return { ok: false, reason: 'busy' };
    }
    captureInFlightRef.current = true;

    try {
      if (!streamRef.current) {
        const progressTimer = window.setTimeout(() => {
          onProgressSpeak?.(t.cameraStarting);
        }, 450);
        const startResult = await startCamera();
        window.clearTimeout(progressTimer);
        if (!startResult.ok) {
          return startResult;
        }
      } else {
        const ready = await waitForVideoReady(4000);
        if (!ready) {
          setCameraError(t.cameraNotReady);
          return { ok: false, reason: 'not_ready', message: t.cameraNotReady };
        }
      }

      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        setCameraError(t.cameraNotReady);
        return { ok: false, reason: 'not_ready', message: t.cameraNotReady };
      }

      setCameraError('');
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setCameraError(t.captureFailed);
        return { ok: false, reason: 'capture_failed', message: t.captureFailed };
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      if (!blob) {
        setCameraError(t.captureFailed);
        return { ok: false, reason: 'capture_failed', message: t.captureFailed };
      }

      const file = new File([blob], 'camera-capture.jpg', { type: 'image/jpeg' });
      stopCamera();
      const uploaded = await onUploadImage(file, question);
      if (uploaded === false) {
        return { ok: false, reason: 'upload_failed' };
      }
      return { ok: true };
    } finally {
      captureInFlightRef.current = false;
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      captureAndAnalyze: captureFrame,
      isCameraRunning: () => Boolean(streamRef.current),
    }),
    [isBusy, language, onProgressSpeak, onUploadImage, question]
  );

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
});
