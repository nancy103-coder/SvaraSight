import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CameraIcon } from './Icons';

const PANEL_COPY = {
  en: {
    heading: (modeTitle) => `Camera & Image (${modeTitle})`,
    note: 'Camera is used only when you press Start Camera to capture a single frame. Without an AI vision key, SVARASIGHT runs local OCR only and never fabricates unseen objects.',
    questionLabel: 'Optional question about this image',
    questionPlaceholder: 'e.g., What is on the left? / What is written here?',
    uploadBtn: 'Upload Image',
    uploadDocBtn: 'Upload Document (PDF, DOCX, JPG, PNG)',
    fileSelected: (name) => `Selected ${name}. Processing now.`,
    startCamera: 'Start Camera',
    switchCamera: 'Switch Camera',
    rearCamera: 'Rear Camera',
    frontCamera: 'Front Camera',
    captureBtn: 'Capture & Analyze',
    closeCamera: 'Close Camera',
    httpsRequired: 'Camera access on mobile requires HTTPS. Please open this site over https:// or localhost.',
    cameraUnsupported: 'Camera capture is not supported in this browser. Please upload an image file instead.',
    cameraDenied: (msg) => `Camera permission was denied (${msg}). Allow camera access in your browser, or upload an image.`,
    cameraUnavailable: 'No camera was found on this device. You can still upload an image file.',
    cameraDisconnected: 'Camera was disconnected. Click Start Camera to reconnect.',
    cameraLoading: 'Initializing camera…',
    cameraStarting: 'Starting camera, please hold steady.',
    analyzing: 'Analyzing what I see, one moment.',
    capturingStatus: 'Capturing image…',
    analyzingStatus: 'Analyzing image…',
    resultLabel: 'Result',
    cameraNotReady: 'Camera video stream is not ready yet. Please try again.',
    captureFailed: 'Could not capture an image from the camera. Please try again.',
    activeImageLabel: 'Last Captured Image:',
    followUpReady: 'Follow-up ready',
    cameraActiveBadge: 'Camera Live',
    cameraLoadingBadge: 'Starting…',
    cameraOffBadge: 'Camera Off',
  },
  hi: {
    heading: (modeTitle) => `${modeTitle} — कैमरा और छवि`,
    note: 'कहें "मेरे आसपास क्या है" या "दस्तावेज़ पढ़ो" — कैमरा अपने आप शुरू होकर फ़ोटो लेगा। आप फ़ाइल अपलोड भी कर सकते हैं।',
    questionLabel: 'इस छवि के बारे में वैकल्पिक प्रश्न',
    questionPlaceholder: 'जैसे: बाईं ओर क्या है? / यहाँ क्या लिखा है?',
    uploadBtn: 'फ़ोटो अपलोड करें',
    uploadDocBtn: 'दस्तावेज़ अपलोड करें (PDF, DOCX, JPG, PNG)',
    fileSelected: (name) => `फ़ाइल ${name} चुनी गई। प्रोसेस हो रहा है।`,
    startCamera: 'कैमरा शुरू करें',
    switchCamera: 'कैमरा बदलें',
    rearCamera: 'पीछे का कैमरा',
    frontCamera: 'सामने का कैमरा',
    captureBtn: 'कैप्चर और विश्लेषण करें',
    closeCamera: 'कैमरा बंद करें',
    httpsRequired: 'मोबाइल पर कैमरा चलाने के लिए HTTPS आवश्यक है। कृपया https:// से खोलें।',
    cameraUnsupported: 'इस ब्राउज़र में कैमरा समर्थित नहीं है। कृपया छवि फ़ाइल अपलोड करें।',
    cameraDenied: (msg) => `कैमरा अनुमति अस्वीकृत (${msg})। ब्राउज़र में अनुमति दें या फ़ाइल अपलोड करें।`,
    cameraUnavailable: 'इस डिवाइस पर कोई कैमरा नहीं मिला। आप छवि फ़ाइल अपलोड कर सकते हैं।',
    cameraDisconnected: 'कैमरा डिस्कनेक्ट हो गया। फिर से जोड़ने के लिए कैमरा शुरू करें दबाएं।',
    cameraLoading: 'कैमरा शुरू हो रहा है…',
    cameraStarting: 'कैमरा शुरू हो रहा है, कृपया स्थिर रहें।',
    analyzing: 'मैं देख रहा हूँ, एक क्षण रुकें।',
    capturingStatus: 'फ़ोटो कैप्चर हो रही है…',
    analyzingStatus: 'छवि का विश्लेषण हो रहा है…',
    resultLabel: 'परिणाम',
    cameraNotReady: 'कैमरा वीडियो स्ट्रीम अभी तैयार नहीं है। कृपया फिर प्रयास करें।',
    captureFailed: 'कैमरे से फ़ोटो कैप्चर नहीं हो सकी। कृपया फिर प्रयास करें।',
    activeImageLabel: 'अंतिम कैप्चर की गई छवि:',
    followUpReady: 'अनुवर्ती प्रश्न तैयार',
    cameraActiveBadge: 'कैमरा सक्रिय',
    cameraLoadingBadge: 'शुरू हो रहा है…',
    cameraOffBadge: 'कैमरा बंद',
  },
};

export const CameraVisionPanel = forwardRef(function CameraVisionPanel(
  {
    activeMode,
    language = 'en',
    onUploadImage,
    onProgressSpeak,
    onUnlockAudio,
    isBusy,
    activeImage,
    latestResult,
  },
  ref
) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState('');
  const [question, setQuestion] = useState('');
  const busy = Boolean(isBusy || localBusy);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileRef = useRef(null);
  const captureInFlightRef = useRef(false);
  const cameraStartPromiseRef = useRef(null);
  const mountedRef = useRef(true);
  const userStoppedRef = useRef(false);
  const shouldResumeOnVisibleRef = useRef(false);

  const t = PANEL_COPY[language] || PANEL_COPY.en;

  const hasLiveStream = () =>
    Boolean(
      streamRef.current &&
        streamRef.current.getVideoTracks().some((track) => track.readyState === 'live')
    );

  const stopCamera = (explicit = true) => {
    if (explicit) {
      userStoppedRef.current = true;
      shouldResumeOnVisibleRef.current = false;
    }
    streamRef.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (mountedRef.current) {
      setCameraActive(false);
      setCameraLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera(false);
    };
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

  const startCamera = async (requestedFacing = facingMode) => {
    if (hasLiveStream() && requestedFacing === facingMode) {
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
    userStoppedRef.current = false;
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setCameraError(t.httpsRequired);
      return { ok: false, reason: 'insecure_context', message: t.httpsRequired };
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t.cameraUnsupported);
      return { ok: false, reason: 'unsupported', message: t.cameraUnsupported };
    }

    if (hasLiveStream()) {
      stopCamera(false);
    }

    setCameraLoading(true);
    const startPromise = (async () => {
      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: requestedFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch (constraintErr) {
          if (constraintErr?.name === 'OverconstrainedError') {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          } else {
            throw constraintErr;
          }
        }
        if (!mountedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return { ok: false, reason: 'unmounted' };
        }
        stream.getVideoTracks().forEach((track) => {
          track.onended = () => {
            streamRef.current = null;
            if (mountedRef.current) {
              setCameraActive(false);
              if (!userStoppedRef.current && document.visibilityState === 'visible') {
                setCameraError(t.cameraDisconnected);
              }
            }
          };
        });
        streamRef.current = stream;
        setFacingMode(requestedFacing);
        setCameraActive(true);
        setCameraLoading(false);

        const ready = await waitForVideoReady();
        if (!ready) {
          setCameraError(t.cameraNotReady);
          return { ok: false, reason: 'not_ready', message: t.cameraNotReady };
        }
        return { ok: true };
      } catch (err) {
        const errName = err?.name || '';
        const isNotFound = errName === 'NotFoundError' || errName === 'DevicesNotFoundError';
        const msg = isNotFound ? t.cameraUnavailable : t.cameraDenied(err?.message || 'error');
        if (mountedRef.current) {
          setCameraLoading(false);
          setCameraError(msg);
        }
        return {
          ok: false,
          reason: isNotFound ? 'unavailable' : 'permission_denied',
          message: msg,
        };
      } finally {
        cameraStartPromiseRef.current = null;
      }
    })();

    cameraStartPromiseRef.current = startPromise;
    return startPromise;
  };

  const handleSwitchCamera = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    await startCamera(nextFacing);
  };

  useEffect(() => {
    // Automatically request permission and initialize camera on mount; falls back to Start button if blocked.
    startCamera('environment');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (hasLiveStream()) {
          shouldResumeOnVisibleRef.current = true;
          stopCamera(false);
        }
      } else if (document.visibilityState === 'visible') {
        if (shouldResumeOnVisibleRef.current && !userStoppedRef.current) {
          shouldResumeOnVisibleRef.current = false;
          startCamera(facingMode);
        }
      }
    };
    const handlePageHide = () => {
      if (hasLiveStream()) {
        shouldResumeOnVisibleRef.current = true;
        stopCamera(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode]);

  const captureFrame = async (overrideQuestion = null, overrideMode = null) => {
    if (busy || captureInFlightRef.current) {
      return { ok: false, reason: 'busy' };
    }
    captureInFlightRef.current = true;
    setLocalBusy(true);
    setStatusMessage(t.capturingStatus);

    try {
      if (!hasLiveStream()) {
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
      const maxDim = 1920;
      const rawW = video.videoWidth;
      const rawH = video.videoHeight;
      const scale = Math.max(rawW, rawH) > maxDim ? maxDim / Math.max(rawW, rawH) : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(rawW * scale));
      canvas.height = Math.max(1, Math.round(rawH * scale));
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
      const effectiveQuestion =
        typeof overrideQuestion === 'string' && overrideQuestion.trim()
          ? overrideQuestion.trim()
          : question;

      setStatusMessage(t.analyzingStatus);
      let uploadDone = false;
      const analyzeTimer = window.setTimeout(() => {
        if (!uploadDone) {
          onProgressSpeak?.(t.analyzing);
        }
      }, 650);
      const uploaded = await onUploadImage(file, effectiveQuestion, overrideMode);
      uploadDone = true;
      window.clearTimeout(analyzeTimer);
      if (uploaded === false) {
        return { ok: false, reason: 'upload_failed' };
      }
      return { ok: true };
    } catch (err) {
      const msg = err?.message || t.captureFailed;
      setCameraError(msg);
      return { ok: false, reason: 'error', message: msg };
    } finally {
      captureInFlightRef.current = false;
      if (mountedRef.current) {
        setLocalBusy(false);
        setStatusMessage('');
      }
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      captureAndAnalyze: (overrideQuestion = null, overrideMode = null) =>
        captureFrame(overrideQuestion, overrideMode),
      isCameraRunning: () => hasLiveStream(),
    }),
    [isBusy, language, onProgressSpeak, onUploadImage, question]
  );

  return (
    <div className="tool-panel" aria-labelledby="camera-panel-heading">
      <div className="turn-meta" style={{ marginBottom: '0.5rem' }}>
        <h3 id="camera-panel-heading" className="tool-title" style={{ margin: 0 }}>
          {t.heading(activeMode.title)}
        </h3>
        <span className={`source-badge ${cameraActive ? 'source-ai' : 'source-local-command'}`}>
          {cameraLoading ? t.cameraLoadingBadge : cameraActive ? t.cameraActiveBadge : t.cameraOffBadge}
        </span>
      </div>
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
          accept={
            activeMode?.id === 'document_reader'
              ? 'application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx,image/png,image/jpeg,image/webp'
              : 'image/png,image/jpeg,image/webp,image/gif'
          }
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onProgressSpeak?.(t.fileSelected(file.name));
              onUploadImage(file, question);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            onUnlockAudio?.();
            fileRef.current?.click();
          }}
          disabled={busy}
        >
          <CameraIcon />
          <span>{activeMode?.id === 'document_reader' ? t.uploadDocBtn : t.uploadBtn}</span>
        </button>

        {!cameraActive ? (
          <button type="button" className="btn-secondary" onClick={() => startCamera(facingMode)} disabled={busy || cameraLoading}>
            <span>{t.startCamera}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onUnlockAudio?.();
                captureFrame();
              }}
              disabled={busy}
            >
              <span>{busy ? t.analyzingStatus : t.captureBtn}</span>
            </button>
            <button type="button" className="btn-secondary" onClick={handleSwitchCamera} disabled={busy || cameraLoading}>
              <span>{t.switchCamera} ({facingMode === 'environment' ? t.rearCamera : t.frontCamera})</span>
            </button>
            <button type="button" className="btn-secondary" onClick={() => stopCamera(true)}>
              <span>{t.closeCamera}</span>
            </button>
          </>
        )}
      </div>

      {(statusMessage || busy) && (
        <div className="safety-result" role="status" aria-live="polite">
          <strong>{statusMessage || t.analyzingStatus}</strong>
        </div>
      )}

      {cameraError && (
        <div className="error-box" role="alert">
          {cameraError}
        </div>
      )}

      {latestResult?.text && !busy && (
        <div
          className={latestResult.source === 'unavailable' ? 'error-box' : 'safety-result'}
          role={latestResult.source === 'unavailable' ? 'alert' : 'status'}
          aria-live="polite"
        >
          <div className="turn-meta">
            <strong>{latestResult.headline || t.resultLabel}</strong>
            {latestResult.source && (
              <span className="source-badge">{latestResult.source}</span>
            )}
          </div>
          <p className="turn-text">{latestResult.text}</p>
          {latestResult.disclaimer && (
            <p className="turn-disclaimer">{latestResult.disclaimer}</p>
          )}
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
