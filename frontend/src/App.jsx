import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CameraVisionPanel } from './components/CameraVisionPanel';
import { ConversationFeed } from './components/ConversationFeed';
import { FeatureIcon } from './components/Icons';
import { SafetyPanel } from './components/SafetyPanel';
import { SiteHeader } from './components/SiteHeader';
import { VoiceOrbStage } from './components/VoiceOrbStage';
import { FEATURE_MODES, LANGUAGES, UI_COPY, getModeMeta } from './data/modes';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { fetchHealth, queryAssistant, uploadVisionImage } from './services/api';
import { createCommandHandlers } from './voice/commandHandlers';
import { GLOBAL_INTENTS, matchVoiceIntent } from './voice/commandRouter';
import { answerFromDocument } from './voice/documentFollowUp';

/* ---- Section refs for scroll-to navigation ---- */
function scrollToRef(ref) {
  ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const VISION_VOICE_COPY = {
  en: {
    cameraNotStarted: 'Camera is not started yet. Press Start Camera first, or upload an image.',
    uploadFailed: 'I could not analyze that image right now. Please try again.',
    analysisFailed: 'I could not analyze that image. Please try again.',
    connectionFailed: 'I could not reach the assistant right now. Please check your connection and try again.',
  },
  hi: {
    cameraNotStarted: 'कैमरा अभी शुरू नहीं हुआ है। पहले कैमरा शुरू करें दबाएं, या फ़ोटो अपलोड करें।',
    uploadFailed: 'मैं अभी इस छवि का विश्लेषण नहीं कर सका। कृपया फिर प्रयास करें।',
    analysisFailed: 'छवि विश्लेषण विफल रहा। कृपया फिर प्रयास करें।',
    connectionFailed: 'मैं अभी सहायक से जुड़ नहीं सका। कृपया कनेक्शन जांचें और फिर प्रयास करें।',
  },
};

const SECTION_LABELS = {
  en: {
    footerTagline: 'Voice-First Visual Companion',
    footerLangLabel: 'Supported languages:',
    footerA11yLabel: 'Accessibility:',
    footerA11y:
      'SVARASIGHT is designed with accessibility at its core. Keyboard navigation, screen reader support, high contrast, reduced motion, and minimum 44 px touch targets are built in.',
    footerBottom: 'SVARASIGHT · Voice-first Seeing Assistant',
  },
  hi: {
    footerTagline: 'वॉइस-फर्स्ट विज़ुअल साथी',
    footerLangLabel: 'समर्थित भाषाएं:',
    footerA11yLabel: 'सुलभता:',
    footerA11y:
      'SVARASIGHT सुलभता को केंद्र में रखकर बनाया गया है — कीबोर्ड नेविगेशन, स्क्रीन रीडर, उच्च कंट्रास्ट और 44px टच टारगेट।',
    footerBottom: 'SVARASIGHT · वॉइस-फर्स्ट सीइंग असिस्टेंट',
  },
};

export default function App() {
  const [language, setLanguage] = useState('en');
  const [highContrast, setHighContrast] = useState(
    () => localStorage.getItem('svarasight_high_contrast') === 'true'
  );
  const [textSize, setTextSize] = useState(
    () => localStorage.getItem('svarasight_text_size') || 'normal'
  );
  const [activeModeId, setActiveModeId] = useState(FEATURE_MODES[0].id);
  const [activePanel, setActivePanel] = useState(null);
  const [srAnnouncement, setSrAnnouncement] = useState('');
  const [pendingSafetyMsg, setPendingSafetyMsg] = useState('');
  const [lastSafetyContext, setLastSafetyContext] = useState(null);
  const [promptText, setPromptText] = useState('');
  const [messages, setMessages] = useState([]);
  const [lastExtractedText, setLastExtractedText] = useState('');
  const [lastExtractedFields, setLastExtractedFields] = useState({});
  const [lastUploadedImage, setLastUploadedImage] = useState(null);
  const [docSession, setDocSession] = useState({
    paragraphs: [],
    currentIndex: 0,
    status: 'idle',
  });
  const [health, setHealth] = useState(null);

  const voiceRef = useRef(null);

  const copy = UI_COPY[language] || UI_COPY.en;
  const sectionLabels = SECTION_LABELS[language] || SECTION_LABELS.en;

  const cameraPanelRef = useRef(null);
  const safetyPanelRef = useRef(null);
  const homeHeadingRef = useRef(null);
  const featureHeadingRef = useRef(null);
  const cameraMountWaitersRef = useRef([]);
  const isUploadingRef = useRef(false);
  const captureCommandInFlightRef = useRef(false);

  const activeMode = useMemo(
    () => getModeMeta(activeModeId, language),
    [activeModeId, language]
  );

  const latestAssistantMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant' && messages[i].text) {
        return messages[i];
      }
    }
    return null;
  }, [messages]);

  const lastSpoken = latestAssistantMessage?.text || '';

  const appendTurn = useCallback((turn) => {
    setMessages((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...turn },
    ]);
  }, []);

  const handleTranscriptRef = useRef(null);

  const voice = useVoiceEngine({
    language,
    onTranscript: (text) => handleTranscriptRef.current?.(text),
  });

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (activePanel === 'camera' && cameraPanelRef.current && cameraMountWaitersRef.current.length > 0) {
      const waiters = cameraMountWaitersRef.current.splice(0);
      waiters.forEach((resolve) => resolve(cameraPanelRef.current));
    }
  }, [activePanel]);

  useEffect(() => {
    if (activePanel) {
      const meta = getModeMeta(activeModeId, language);
      setSrAnnouncement(`${meta.title} opened.`);
      window.setTimeout(() => featureHeadingRef.current?.focus(), 40);
    }
  }, [activePanel, activeModeId, language]);

  const navigateHome = useCallback(() => {
    setActivePanel(null);
    setSrAnnouncement(language === 'hi' ? 'होम स्क्रीन पर वापस।' : 'Returned to Home screen.');
    window.setTimeout(() => homeHeadingRef.current?.focus(), 40);
  }, [language]);

  const waitForCameraPanelMount = useCallback((timeoutMs = 2000) => {
    if (cameraPanelRef.current) {
      return Promise.resolve(cameraPanelRef.current);
    }
    return new Promise((resolve) => {
      let timerId = null;
      const done = (panel) => {
        if (timerId !== null) window.clearTimeout(timerId);
        resolve(panel);
      };
      cameraMountWaitersRef.current.push(done);
      timerId = window.setTimeout(() => {
        cameraMountWaitersRef.current = cameraMountWaitersRef.current.filter((fn) => fn !== done);
        resolve(cameraPanelRef.current);
      }, timeoutMs);
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.highContrast = String(highContrast);
    localStorage.setItem('svarasight_high_contrast', String(highContrast));
  }, [highContrast]);

  useEffect(() => {
    document.documentElement.dataset.textSize = textSize;
    localStorage.setItem('svarasight_text_size', textSize);
  }, [textSize]);

  const cycleTextSize = useCallback(() => {
    setTextSize((prev) => (prev === 'normal' ? 'large' : prev === 'large' ? 'xlarge' : 'normal'));
  }, []);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch(() => {
        if (active) setHealth({ status: 'offline' });
      });
    return () => {
      active = false;
    };
  }, []);

  const resetConversation = useCallback(() => {
    voice.stopSpeaking();
    setMessages([]);
    setLastExtractedText('');
    setLastExtractedFields({});
    setLastUploadedImage((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setActivePanel('camera');
  }, [voice]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        voice.stopSpeaking();
        return;
      }

      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }

      if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (voice.voiceState === 'listening') {
          voice.stopListening();
        } else if (voice.voiceState !== 'processing') {
          voice.beginListening();
        }
      } else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (lastSpoken) {
          e.preventDefault();
          voice.speakText(lastSpoken, { force: true });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lastSpoken, voice]);

  const processUserInput = useCallback(
    async (rawText) => {
      const cleaned = (rawText || '').trim();
      if (!cleaned) return;

      voice.unlockAudio();
      voice.stopSpeaking();
      setPromptText('');
      appendTurn({ role: 'user', text: cleaned });

      const matched = matchVoiceIntent(cleaned);

      const runMatchedHandler = () => {
        const handlers = createCommandHandlers({
          language,
          lastSpoken,
          setLanguage,
          setActivePanel,
          resetConversation,
          stopSpeaking: voice.stopSpeaking,
          interrupt: voice.interrupt,
          speakText: (txt) => voice.speakText(txt, { force: true }),
          adjustSpeechRate: voice.adjustSpeechRate,
        });

        const handler = handlers[matched.intent];
        if (!handler) return false;

        const outcome = handler(matched.params);
        if (outcome.modeSwitch) setActiveModeId(outcome.modeSwitch);
        if (outcome.openPanel !== undefined) {
          if (outcome.openPanel === null) {
            navigateHome();
          } else {
            setActivePanel(outcome.openPanel);
          }
        }
        if (outcome.analyzeMessage) {
          setPendingSafetyMsg(outcome.analyzeMessage);
        } else if (outcome.openPanel === 'safety') {
          setPendingSafetyMsg('');
        }
        if (!outcome.silent && outcome.spokenResponse) {
          appendTurn({
            role: 'assistant',
            headline: outcome.headline,
            text: outcome.spokenResponse,
            source: 'local-command',
          });
          voice.speakText(outcome.spokenResponse);
        }
        return true;
      };

      if (matched && GLOBAL_INTENTS.has(matched.intent)) {
        runMatchedHandler();
        return;
      }

      if (activePanel === 'safety' && !matched && safetyPanelRef.current) {
        // If we already analyzed a message/screenshot and user asks a follow-up (e.g. "Why is this risky?"),
        // send to assistant with safety context; otherwise analyze the dictated text as a suspicious message.
        const isFollowUp =
          Boolean(lastSafetyContext) &&
          /\b(why|what|how|should i|safe|explain|tell me more|risk|क्यों|क्या|कैसे|सुरक्षित)\b/i.test(cleaned);
        if (!isFollowUp) {
          safetyPanelRef.current.analyzeVoiceMessage(cleaned);
          return;
        }
      }

      if (
        matched &&
        [
          'doc_pause',
          'doc_resume',
          'doc_stop',
          'doc_next',
          'doc_prev',
          'doc_heading',
          'doc_find_date',
          'doc_find_amount',
          'doc_summarize',
          'doc_read_all',
        ].includes(matched.intent)
      ) {
        const paras = docSession.paragraphs;
        const hasDoc = paras.length > 0 || Boolean(lastExtractedText);
        if (!hasDoc) {
          const noDocMsg =
            language === 'hi'
              ? 'अभी कोई दस्तावेज़ नहीं पढ़ा गया है। पहले "दस्तावेज़ पढ़ो" कहें।'
              : 'No document has been read yet. Say "Read this document" first.';
          appendTurn({ role: 'assistant', headline: 'Document Reader', text: noDocMsg, source: 'local-command' });
          voice.speakText(noDocMsg);
          return;
        }

        const startReadingFrom = (idx, prefix = '') => {
          const safeIdx = Math.max(0, Math.min(idx, Math.max(0, paras.length - 1)));
          const slice = paras.length > 0 ? paras.slice(safeIdx) : [lastExtractedText];
          const items = prefix ? [prefix, ...slice] : slice;
          const offset = prefix ? 1 : 0;
          setDocSession((prev) => ({ ...prev, currentIndex: safeIdx, status: 'reading' }));
          voice.speakSequence(items, {
            force: true,
            onItemStart: (i) => {
              if (i >= offset) {
                setDocSession((prev) => ({ ...prev, currentIndex: safeIdx + (i - offset), status: 'reading' }));
              }
            },
            onComplete: () => {
              setDocSession((prev) => ({ ...prev, status: 'done' }));
            },
          });
        };

        if (matched.intent === 'doc_pause') {
          voice.stopSpeaking();
          setDocSession((prev) => ({ ...prev, status: 'paused' }));
          const msg = language === 'hi' ? 'पढ़ना रोक दिया गया है।' : 'Reading paused.';
          appendTurn({ role: 'assistant', headline: 'Document Reader', text: msg, source: 'local-command' });
          return;
        }
        if (matched.intent === 'doc_stop') {
          voice.stopSpeaking();
          setDocSession((prev) => ({ ...prev, status: 'idle', currentIndex: 0 }));
          const msg = language === 'hi' ? 'पढ़ना बंद कर दिया गया है।' : 'Stopped reading.';
          appendTurn({ role: 'assistant', headline: 'Document Reader', text: msg, source: 'local-command' });
          return;
        }
        if (matched.intent === 'doc_resume') {
          startReadingFrom(docSession.currentIndex);
          return;
        }
        if (matched.intent === 'doc_next') {
          if (docSession.currentIndex + 1 >= paras.length) {
            const msg = language === 'hi' ? 'यह अंतिम पैराग्राफ है।' : 'That was the last paragraph.';
            appendTurn({ role: 'assistant', headline: 'Document Reader', text: msg, source: 'local-command' });
            voice.speakText(msg, { force: true });
            return;
          }
          startReadingFrom(docSession.currentIndex + 1);
          return;
        }
        if (matched.intent === 'doc_prev') {
          startReadingFrom(Math.max(0, docSession.currentIndex - 1));
          return;
        }
        if (matched.intent === 'doc_heading') {
          const heading = paras[0] || lastExtractedText.split('\n')[0];
          appendTurn({ role: 'assistant', headline: 'Document Heading', text: heading, source: 'local-ocr' });
          voice.speakText(heading, { force: true });
          return;
        }
        if (matched.intent === 'doc_read_all') {
          const intro = language === 'hi' ? 'पूरा दस्तावेज़ पढ़ रहा हूँ।' : 'Reading the whole document.';
          startReadingFrom(0, intro);
          return;
        }
        if (matched.intent === 'doc_find_date' || matched.intent === 'doc_find_amount') {
          const q = matched.intent === 'doc_find_date' ? 'what is the date' : 'what is the total amount';
          const ans = answerFromDocument(q, {
            extractedText: lastExtractedText,
            fields: lastExtractedFields,
            language,
          });
          if (ans) {
            appendTurn({ role: 'assistant', headline: 'Document Reader', text: ans, source: 'local-ocr' });
            voice.speakText(ans, { force: true });
            return;
          }
        }
        if (matched.intent === 'doc_summarize') {
          voice.setProcessing(true);
          try {
            const result = await queryAssistant({
              prompt: cleaned,
              mode: 'document_reader',
              language,
              context: {
                extracted_text: lastExtractedText,
                extracted_fields: Object.keys(lastExtractedFields).length > 0 ? lastExtractedFields : undefined,
              },
            });
            appendTurn({
              role: 'assistant',
              headline: result.headline,
              text: result.spoken_response,
              source: result.response_source || 'ai',
            });
            voice.setProcessing(false);
            voice.speakText(result.spoken_response, { force: true });
          } catch {
            voice.setProcessing(false);
            const errMsg = VISION_VOICE_COPY[language]?.connectionFailed || VISION_VOICE_COPY.en.connectionFailed;
            voice.speakText(errMsg);
          }
          return;
        }
      }

      if (matched?.intent === 'capture_and_analyze') {
        const useExisting =
          Boolean(matched.params?.allowExistingImage) && Boolean(lastUploadedImage?.imageId);
        if (!useExisting) {
          if (captureCommandInFlightRef.current || isUploadingRef.current || voice.voiceState === 'processing') {
            return;
          }
          captureCommandInFlightRef.current = true;
          const visionCopy = VISION_VOICE_COPY[language] || VISION_VOICE_COPY.en;
          const targetMode = matched.params?.mode || 'seeing_assistant';
          const seeingMeta = getModeMeta('seeing_assistant', language);

          try {
            setActiveModeId(targetMode);
            if (activePanel !== 'camera') {
              setActivePanel('camera');
            }
            const panel = await waitForCameraPanelMount();
            if (!panel) {
              appendTurn({
                role: 'assistant',
                headline: seeingMeta.title,
                text: visionCopy.cameraNotStarted,
                source: 'local-command',
              });
              voice.speakText(visionCopy.cameraNotStarted);
              return;
            }

            const captureResult = await panel.captureAndAnalyze(matched.params?.question || '', targetMode);
            if (!captureResult?.ok && captureResult?.message) {
              appendTurn({
                role: 'assistant',
                headline: seeingMeta.title,
                text: captureResult.message,
                source: 'local-command',
              });
              voice.speakText(captureResult.message);
            }
          } finally {
            captureCommandInFlightRef.current = false;
          }
          return;
        }
      }

      if (matched && runMatchedHandler()) {
        return;
      }

      if (lastExtractedText) {
        const docAnswer = answerFromDocument(cleaned, {
          extractedText: lastExtractedText,
          fields: lastExtractedFields,
          language,
        });
        if (docAnswer) {
          appendTurn({
            role: 'assistant',
            headline: activeMode.title,
            text: docAnswer,
            source: 'local-ocr',
          });
          voice.speakText(docAnswer);
          return;
        }
      }

      if (
        lastUploadedImage?.file &&
        !lastUploadedImage?.imageId &&
        health?.ai_mode === 'configured'
      ) {
        const visionCopy = VISION_VOICE_COPY[language] || VISION_VOICE_COPY.en;
        voice.setProcessing(true);
        try {
          const result = await uploadVisionImage({
            file: lastUploadedImage.file,
            mode: activeModeId,
            language,
            question: cleaned,
          });
          appendTurn({
            role: 'assistant',
            headline: `${activeMode.title} (${lastUploadedImage.filename})`,
            text: result.spoken_summary,
            details: [...(result.detected_elements || []), ...(result.safety_alerts || [])],
            disclaimer: result.disclaimer,
            source: result.response_source,
          });
          voice.setProcessing(false);
          voice.speakText(result.spoken_summary);
          return;
        } catch {
          voice.setProcessing(false);
          appendTurn({ role: 'assistant', headline: activeMode.title, text: visionCopy.analysisFailed, source: 'unavailable' });
          voice.speakText(visionCopy.analysisFailed);
          return;
        }
      }

      const visionCopy = VISION_VOICE_COPY[language] || VISION_VOICE_COPY.en;
      voice.setProcessing(true);
      try {
        const historyPayload = messages.slice(-6).map((m) => ({
          role: m.role,
          text: m.text,
        }));
        const result = await queryAssistant({
          prompt: cleaned,
          mode: activeModeId,
          language,
          context: {
            history: historyPayload,
            image_id: lastUploadedImage?.imageId || undefined,
            extracted_text:
              activeModeId === 'digital_safety' && lastSafetyContext
                ? `Analyzed message: ${lastSafetyContext.message}\nRisk: ${lastSafetyContext.risk_level}\nIndicators: ${(lastSafetyContext.indicators || []).join('; ')}`
                : lastExtractedText || undefined,
            extracted_fields:
              Object.keys(lastExtractedFields).length > 0 ? lastExtractedFields : undefined,
          },
        });

        appendTurn({
          role: 'assistant',
          headline: result.headline,
          text: result.spoken_response,
          details: result.action_hints,
          disclaimer: result.disclaimer,
          source: result.response_source || 'local-fallback',
        });
        voice.setProcessing(false);
        voice.speakText(result.spoken_response);
      } catch {
        voice.setProcessing(false);
        appendTurn({
          role: 'assistant',
          headline: activeMode.title,
          text: visionCopy.connectionFailed,
          source: 'unavailable',
        });
        voice.speakText(visionCopy.connectionFailed);
      }
    },
    [
      activeMode.title,
      activeModeId,
      activePanel,
      appendTurn,
      health?.ai_mode,
      language,
      lastExtractedFields,
      lastExtractedText,
      lastSpoken,
      lastUploadedImage,
      messages,
      resetConversation,
      voice,
      waitForCameraPanelMount,
    ]
  );

  handleTranscriptRef.current = processUserInput;

  const handleUploadImage = useCallback(
    async (file, question = '', modeOverride = null) => {
      if (isUploadingRef.current) return;
      isUploadingRef.current = true;
      const effectiveMode = modeOverride || activeModeId;
      const visionCopy = VISION_VOICE_COPY[language] || VISION_VOICE_COPY.en;

      const previewUrl = URL.createObjectURL(file);
      setLastUploadedImage((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return { file, previewUrl, filename: file.name };
      });
      appendTurn({
        role: 'user',
        text: question ? `Uploaded ${file.name}: "${question}"` : `Uploaded image: ${file.name}`,
      });
      voice.setProcessing(true);

      try {
        const result = await uploadVisionImage({
          file,
          mode: effectiveMode,
          language,
          question,
        });
        if (result.image_id) {
          setLastUploadedImage((prev) =>
            prev ? { ...prev, imageId: result.image_id } : prev
          );
        }
        if (result.extracted_text) {
          setLastExtractedText(result.extracted_text);
        }
        if (result.extracted_fields) {
          setLastExtractedFields(result.extracted_fields);
        }

        const combinedDetails = [
          ...(result.detected_elements || []),
          ...(result.safety_alerts || []),
        ];
        const summaryText = result.spoken_summary || visionCopy.analysisFailed;

        appendTurn({
          role: 'assistant',
          headline: `${activeMode.title} (${result.filename})`,
          text: summaryText,
          details: combinedDetails,
          disclaimer: result.disclaimer,
          source: result.response_source,
        });
        voice.setProcessing(false);

        if (effectiveMode === 'document_reader' && result.paragraphs?.length > 0 && result.document_quality !== 'empty') {
          const intro = language === 'hi' ? 'दस्तावेज़ मिल गया। पढ़ रहा हूँ।' : 'Document ready. Reading now.';
          setDocSession({
            paragraphs: result.paragraphs,
            currentIndex: 0,
            status: 'reading',
          });
          voice.speakSequence([intro, ...result.paragraphs], {
            force: true,
            onItemStart: (i) => {
              if (i >= 1) {
                setDocSession((prev) => ({ ...prev, currentIndex: i - 1, status: 'reading' }));
              }
            },
            onComplete: () => {
              setDocSession((prev) => ({ ...prev, status: 'done' }));
            },
          });
        } else {
          voice.speakText(summaryText, { force: true });
        }
        return true;
      } catch {
        voice.setProcessing(false);
        appendTurn({
          role: 'assistant',
          headline: activeMode.title,
          text: visionCopy.uploadFailed,
          source: 'unavailable',
        });
        voice.speakText(visionCopy.uploadFailed, { force: true });
        return false;
      } finally {
        isUploadingRef.current = false;
      }
    },
    [activeMode.title, activeModeId, appendTurn, language, voice]
  );

  const handleModeSelect = (modeId) => {
    const meta = getModeMeta(modeId, language);
    setActiveModeId(modeId);
    setActivePanel(meta.panel);
    // Scroll to voice workspace
    scrollToRef(voiceRef);
  };

  return (
    <>
      <a href="#main-voice-workspace" className="skip-link">
        {copy.skipLink}
      </a>

      <div className="app-shell-full">
        {/* ---- Sticky Header ---- */}
        <SiteHeader
          language={language}
          onLanguageChange={setLanguage}
          highContrast={highContrast}
          onToggleHighContrast={() => setHighContrast((prev) => !prev)}
          textSize={textSize}
          onCycleTextSize={cycleTextSize}
          health={health}
          copy={copy}
          onScrollToVoice={() => {
            navigateHome();
            scrollToRef(voiceRef);
          }}
          onHelp={() => processUserInput('help')}
        />

        <div className="page-content">
          {/* ---- Hero Section with Prominent Voice Interaction ---- */}
          <section className="hero-section" ref={voiceRef} aria-labelledby="hero-main-heading">
            <div className="hero-split">
              <div className="hero-copy-col">
                <div className="hero-eyebrow">
                  <span className="hero-eyebrow-dot" aria-hidden="true" />
                  <span>{copy.tagline}</span>
                </div>

                <h1 id="hero-main-heading" className="hero-h1">
                  {copy.heroTitle}
                </h1>

                <p className="hero-p" role="status" aria-live="polite">
                  {copy.welcomeBanner}
                </p>

                <div className="hero-ctas">
                  <button
                    type="button"
                    className="btn-hero-primary"
                    onClick={() => {
                      voice.unlockAudio();
                      voice.speakText(copy.welcomeMessage, { force: true });
                      voice.beginListening();
                    }}
                    aria-label={voice.audioUnlocked ? copy.startTalking : copy.startAssistant}
                  >
                    <span aria-hidden="true">🎙</span>
                    <span>{voice.audioUnlocked ? copy.startTalking : copy.startAssistant}</span>
                  </button>
                </div>

                <div className="hero-lang-badges" role="group" aria-label={copy.supportedLanguagesLabel}>
                  <span className="hero-lang-badge-label">{copy.supportedLanguagesLabel}</span>
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      className={`hero-lang-pill ${language === lang.code ? 'active' : ''}`}
                      aria-pressed={language === lang.code}
                      onClick={() => setLanguage(lang.code)}
                    >
                      <span className="lang-pill-dot" aria-hidden="true" />
                      {lang.nativeLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="hero-orb-col" id="main-voice-workspace">
                <VoiceOrbStage
                  activeMode={activeMode}
                  voiceState={voice.voiceState}
                  handsFree={voice.handsFree}
                  interimTranscript={voice.interimTranscript}
                  voiceError={voice.voiceError}
                  speechRate={voice.speechRate}
                  speechSupported={voice.speechSupported}
                  asrLocaleSupported={voice.asrLocaleSupported}
                  ttsVoiceAvailable={voice.ttsVoiceAvailable}
                  ttsStatus={voice.ttsStatus}
                  language={language}
                  promptText={promptText}
                  onPromptChange={setPromptText}
                  onToggleHandsFree={() => voice.toggleHandsFree(copy.welcomeMessage)}
                  onSingleListen={
                    voice.voiceState === 'speaking' ? voice.interrupt : voice.beginListening
                  }
                  onStopListening={voice.stopListening}
                  onStopSpeaking={voice.stopSpeaking}
                  docStatus={docSession.status}
                  onPauseReading={() => processUserInput('pause reading')}
                  onResumeReading={() => processUserInput('continue reading')}
                  onRepeatLast={() => {
                    voice.unlockAudio();
                    if (lastSpoken) voice.speakText(lastSpoken, { force: true });
                  }}
                  onSlower={() => {
                    const rate = voice.adjustSpeechRate(-0.15);
                    voice.speakText(copy.speechRateAnnounce(rate), { force: true });
                  }}
                  onFaster={() => {
                    const rate = voice.adjustSpeechRate(0.15);
                    voice.speakText(copy.speechRateAnnounce(rate), { force: true });
                  }}
                  onNewConversation={resetConversation}
                  onHelp={() => processUserInput('help')}
                  onSubmitPrompt={processUserInput}
                  onOpenCamera={() => setActivePanel((prev) => (prev === 'camera' ? null : 'camera'))}
                  latestAssistantMessage={latestAssistantMessage}
                  canRepeat={Boolean(lastSpoken)}
                  hasMessages={messages.length > 0}
                  copy={copy}
                />
              </div>
            </div>
          </section>

          {/* ---- 3-Feature Workspace & Conversation ---- */}
          <div className="workspace-section">
            <div className="workspace-inner">
              <main>
                <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                  {srAnnouncement}
                </div>

                {!activePanel ? (
                  <section aria-labelledby="home-features-heading">
                    <h2
                      id="home-features-heading"
                      ref={homeHeadingRef}
                      tabIndex={-1}
                      className="workspace-heading"
                    >
                      {copy.homeHeading}
                    </h2>
                    <div className="core-features-stack" role="list">
                      {FEATURE_MODES.map((mode) => {
                        const localized = getModeMeta(mode.id, language);
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            role="listitem"
                            className="core-feature-btn"
                            aria-label={`${localized.title}. ${localized.shortHint}`}
                            onClick={() => handleModeSelect(mode.id)}
                          >
                            <FeatureIcon name={mode.icon} size={28} />
                            <span className="core-feature-tab-text">
                              <strong>{localized.title}</strong>
                              <small>{localized.shortHint}</small>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ) : (
                  <section className="active-task-stage" aria-labelledby="active-feature-heading">
                    <div className="feature-nav-bar">
                      <button
                        type="button"
                        className="btn-secondary btn-back-home"
                        aria-label={copy.backToHome}
                        onClick={navigateHome}
                      >
                        ← {copy.backToHome}
                      </button>
                      <h2
                        id="active-feature-heading"
                        ref={featureHeadingRef}
                        tabIndex={-1}
                        className="workspace-heading"
                        style={{ margin: 0 }}
                      >
                        {activeMode.title}
                      </h2>
                    </div>

                    {activePanel === 'camera' && (
                      <CameraVisionPanel
                        ref={cameraPanelRef}
                        activeMode={activeMode}
                        language={language}
                        onUploadImage={handleUploadImage}
                        onProgressSpeak={voice.speakText}
                        onUnlockAudio={voice.unlockAudio}
                        isBusy={voice.voiceState === 'processing'}
                        activeImage={lastUploadedImage}
                        latestResult={latestAssistantMessage}
                      />
                    )}

                    {activePanel === 'safety' && (
                      <SafetyPanel
                        ref={safetyPanelRef}
                        language={language}
                        initialMessage={pendingSafetyMsg}
                        onSpeak={voice.speakText}
                        onAnalysisComplete={(data, msg) =>
                          setLastSafetyContext({
                            message: msg,
                            risk_level: data.risk_level,
                            indicators: data.indicators,
                          })
                        }
                      />
                    )}
                  </section>
                )}

                <ConversationFeed
                  messages={messages}
                  onReadAloud={(text) => voice.speakText(text, { force: true })}
                  copy={copy}
                  language={language}
                />
              </main>
            </div>
          </div>

          {/* ---- Footer ---- */}
          <footer className="site-footer" role="contentinfo">
            <div className="footer-inner">
              <div className="footer-brand">
                <p className="footer-title">SVARASIGHT</p>
                <p className="footer-tagline">{sectionLabels.footerTagline}</p>
                <div className="footer-langs" aria-label={sectionLabels.footerLangLabel}>
                  {LANGUAGES.map((lang) => (
                    <span key={lang.code} className="footer-lang-pill">
                      {lang.nativeLabel}
                    </span>
                  ))}
                </div>
              </div>
              <div className="footer-a11y" role="note">
                <strong>{sectionLabels.footerA11yLabel} </strong>
                {sectionLabels.footerA11y}
              </div>
            </div>
            <div className="footer-bottom">
              {sectionLabels.footerBottom}
            </div>
          </footer>
        </div>
      </div>
    </>
  );
}
