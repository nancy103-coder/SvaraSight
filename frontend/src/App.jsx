import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CameraVisionPanel } from './components/CameraVisionPanel';
import { ConversationFeed } from './components/ConversationFeed';
import { DemoPanel } from './components/DemoPanel';
import { FeatureGrid } from './components/FeatureGrid';
import { SiteHeader } from './components/SiteHeader';
import { FeatureIcon } from './components/Icons';
import { MemoryPanel } from './components/MemoryPanel';
import { SafetyPanel } from './components/SafetyPanel';
import { SoundAwarenessPanel } from './components/SoundAwarenessPanel';
import { VoiceFormPanel } from './components/VoiceFormPanel';
import { VoiceOrbStage } from './components/VoiceOrbStage';
import { FEATURE_MODES, LANGUAGES, UI_COPY, getModeMeta } from './data/modes';
import { usePersonalMemory } from './hooks/usePersonalMemory';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { fetchHealth, queryAssistant, uploadVisionImage } from './services/api';
import { createCommandHandlers } from './voice/commandHandlers';
import { GLOBAL_INTENTS, matchVoiceIntent } from './voice/commandRouter';
import { answerFromDocument } from './voice/documentFollowUp';

/* ---- Section refs for scroll-to navigation ---- */
function scrollToRef(ref) {
  ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---- Capability data (honest indicators) ---- */
const CAPABILITIES = {
  en: [
    {
      type: 'local',
      title: 'Local OCR',
      desc: 'Reads printed text from bills, labels and documents entirely on-device using Tesseract.',
    },
    {
      type: 'local',
      title: 'Voice Commands',
      desc: 'All voice routing, memory, forms and navigation are processed locally without an internet connection.',
    },
    {
      type: 'local',
      title: 'Personal Memory',
      desc: 'Stores and recalls item locations entirely in your browser — nothing leaves your device.',
    },
    {
      type: 'local',
      title: 'Scam Shield',
      desc: 'Flags suspicious patterns in messages and links using local rules — no external API required.',
    },
    {
      type: 'ai',
      title: 'AI Scene Description',
      desc: 'Requires a configured Gemini or OpenAI API key. Describes images, scenes and objects.',
    },
    {
      type: 'ai',
      title: 'AI Conversation',
      desc: 'Deep question-and-answer requires an API key. Local fallback always provides basic assistance.',
    },
    {
      type: 'experimental',
      title: 'Sound Awareness',
      desc: 'Monitors ambient sound levels locally using the microphone. Cannot identify specific sounds.',
    },
  ],
  hi: [
    { type: 'local', title: 'लोकल OCR', desc: 'बिल, लेबल और दस्तावेज़ों से प्रिंटेड टेक्स्ट पढ़ता है।' },
    { type: 'local', title: 'वॉइस कमांड', desc: 'सभी नेविगेशन और मेमोरी बिना इंटरनेट के काम करते हैं।' },
    { type: 'local', title: 'पर्सनल मेमोरी', desc: 'सामान की जगह ब्राउज़र में सुरक्षित रहती है।' },
    { type: 'local', title: 'स्कैम शील्ड', desc: 'स्थानीय नियमों से संदिग्ध संदेश पहचानता है।' },
    { type: 'ai', title: 'AI दृश्य विवरण', desc: 'Gemini या OpenAI API कुंजी की आवश्यकता है।' },
    { type: 'ai', title: 'AI वार्तालाप', desc: 'गहन प्रश्नोत्तर के लिए API कुंजी जरूरी है।' },
    { type: 'experimental', title: 'ध्वनि जागरूकता', desc: 'केवल ध्वनि स्तर मापता है (प्रायोगिक)।' },
  ],
};

const HOW_STEPS = {
  en: [
    {
      title: 'Speak or Upload',
      desc: 'Tap the orb to speak a command, or upload a photo of a document, label or scene.',
    },
    {
      title: 'SVARASIGHT Processes',
      desc: 'Your request is handled locally (voice, OCR, memory) or sent to an AI model when configured.',
    },
    {
      title: 'Hear the Answer',
      desc: 'Receive a clear spoken explanation. Repeat, slow down, or ask a follow-up question at any time.',
    },
  ],
  hi: [
    { title: 'बोलें या अपलोड करें', desc: 'ऑर्ब दबाएं या दस्तावेज़ की फ़ोटो अपलोड करें।' },
    { title: 'SVARASIGHT प्रोसेस करता है', desc: 'आपकी विनती स्थानीय रूप से या AI से हल होती है।' },
    { title: 'उत्तर सुनें', desc: 'स्पष्ट बोला गया उत्तर पाएं और अनुवर्ती प्रश्न पूछें।' },
  ],
};

const VISION_VOICE_COPY = {
  en: {
    cameraNotStarted: 'Camera is not started yet. Press Start Camera first, or upload an image.',
    uploadFailed: 'Image upload failed. Please check your connection and try again.',
    analysisFailed: 'Image analysis failed. Please try again.',
  },
  hi: {
    cameraNotStarted: 'कैमरा अभी शुरू नहीं हुआ है। पहले कैमरा शुरू करें दबाएं, या फ़ोटो अपलोड करें।',
    uploadFailed: 'फ़ोटो अपलोड विफल रहा। कृपया कनेक्शन जांचें और फिर प्रयास करें।',
    analysisFailed: 'छवि विश्लेषण विफल रहा। कृपया फिर प्रयास करें।',
  },
};

const SECTION_LABELS = {
  en: {
    featuresEyebrow: 'What SVARASIGHT Can Do',
    featuresH2: 'Everything you need, voice-first',
    featuresDesc: 'Six intelligent features designed for accessibility, all working locally by default.',
    capabilityEyebrow: 'Honest Capability Indicators',
    capabilityH2: 'What runs locally vs. what needs AI',
    howEyebrow: 'Simple by Design',
    howH2: 'How it works',
    footerTagline: 'Voice-First Accessibility Companion',
    footerLangLabel: 'Supported languages:',
    footerA11yLabel: 'Accessibility:',
    footerA11y:
      'SVARASIGHT is designed with accessibility at its core. Keyboard navigation, screen reader support, high contrast, reduced motion, and minimum 44 px touch targets are built in.',
    footerBottom: 'SVARASIGHT · Voice-first accessibility · Built with care',
    localBadge: '⚡ Local',
    aiBadge: '✨ Optional AI',
    expBadge: '🔬 Experimental',
  },
  hi: {
    featuresEyebrow: 'SVARASIGHT क्या कर सकता है',
    featuresH2: 'सब कुछ, वॉइस-फर्स्ट',
    featuresDesc: 'एक्सेसिबिलिटी के लिए डिज़ाइन किए गए छह स्मार्ट फ़ीचर, स्थानीय रूप से काम करते हैं।',
    capabilityEyebrow: 'ईमानदार क्षमता संकेतक',
    capabilityH2: 'क्या स्थानीय है और क्या AI के लिए',
    howEyebrow: 'सरल डिज़ाइन',
    howH2: 'यह कैसे काम करता है',
    footerTagline: 'वॉइस-फर्स्ट एक्सेसिबिलिटी साथी',
    footerLangLabel: 'समर्थित भाषाएं:',
    footerA11yLabel: 'सुलभता:',
    footerA11y:
      'SVARASIGHT सुलभता को केंद्र में रखकर बनाया गया है — कीबोर्ड नेविगेशन, स्क्रीन रीडर, उच्च कंट्रास्ट और 44px टच टारगेट।',
    footerBottom: 'SVARASIGHT · वॉइस-फर्स्ट सुलभता · देखभाल के साथ निर्मित',
    localBadge: '⚡ स्थानीय',
    aiBadge: '✨ वैकल्पिक AI',
    expBadge: '🔬 प्रायोगिक',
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
  const [pendingSafetyMsg, setPendingSafetyMsg] = useState('');
  const [promptText, setPromptText] = useState('');
  const [messages, setMessages] = useState([]);
  const [lastExtractedText, setLastExtractedText] = useState('');
  const [lastExtractedFields, setLastExtractedFields] = useState({});
  const [lastUploadedImage, setLastUploadedImage] = useState(null);
  const [workflowsOpen, setWorkflowsOpen] = useState(false);
  const [health, setHealth] = useState(null);

  // Section refs for smooth scroll navigation
  const voiceRef = useRef(null);
  const featuresRef = useRef(null);
  const howRef = useRef(null);

  const memory = usePersonalMemory();
  const copy = UI_COPY[language] || UI_COPY.en;
  const sectionLabels = SECTION_LABELS[language] || SECTION_LABELS.en;
  const capabilities = CAPABILITIES[language] || CAPABILITIES.en;
  const howSteps = HOW_STEPS[language] || HOW_STEPS.en;

  const voiceFormRef = useRef(null);
  const safetyPanelRef = useRef(null);
  const cameraPanelRef = useRef(null);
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
    setPendingSafetyMsg('');
    setActivePanel(null);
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
          voice.speakText(lastSpoken);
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

      setPromptText('');
      appendTurn({ role: 'user', text: cleaned });

      const matched = matchVoiceIntent(cleaned);

      const runMatchedHandler = () => {
        const handlers = createCommandHandlers({
          language,
          lastSpoken,
          memory,
          setLanguage,
          setActivePanel,
          resetConversation,
          stopSpeaking: voice.stopSpeaking,
          interrupt: voice.interrupt,
          speakText: voice.speakText,
          adjustSpeechRate: voice.adjustSpeechRate,
        });

        const handler = handlers[matched.intent];
        if (!handler) return false;

        const outcome = handler(matched.params);
        if (outcome.modeSwitch) setActiveModeId(outcome.modeSwitch);
        if (outcome.openPanel !== undefined) setActivePanel(outcome.openPanel);
        if (outcome.restartForm) {
          window.setTimeout(() => voiceFormRef.current?.restart(), 0);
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

      if (activePanel === 'forms' && voiceFormRef.current) {
        const spoken = voiceFormRef.current.handleVoiceInput(cleaned);
        if (spoken) {
          appendTurn({
            role: 'assistant',
            headline: activeMode.title,
            text: spoken,
            source: 'local-command',
          });
        }
        return;
      }

      if (activePanel === 'safety' && !matched && safetyPanelRef.current) {
        safetyPanelRef.current.analyzeVoiceMessage(cleaned);
        return;
      }

      if (matched?.intent === 'capture_and_analyze') {
        if (captureCommandInFlightRef.current || isUploadingRef.current || voice.voiceState === 'processing') {
          return;
        }
        captureCommandInFlightRef.current = true;
        const visionCopy = VISION_VOICE_COPY[language] || VISION_VOICE_COPY.en;
        const seeingMeta = getModeMeta('seeing_assistant', language);

        try {
          if (activePanel !== 'camera') {
            setActiveModeId('seeing_assistant');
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

          const captureResult = await panel.captureAndAnalyze();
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
        health?.ai_mode === 'configured' &&
        ['seeing_assistant', 'document_reader', 'smart_shopping', 'public_transport'].includes(activeModeId)
      ) {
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
        } catch (err) {
          voice.setProcessing(false);
          const msg = err.message || 'Unable to analyze follow-up question on image.';
          appendTurn({ role: 'assistant', headline: 'Vision Error', text: msg, source: 'unavailable' });
          voice.speakText(msg);
          return;
        }
      }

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
            extracted_text: lastExtractedText || undefined,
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
      } catch (err) {
        voice.setProcessing(false);
        const msg = err.message || 'Unable to reach SVARASIGHT backend.';
        appendTurn({
          role: 'assistant',
          headline: 'Connection Error',
          text: msg,
          source: 'unavailable',
        });
        voice.speakText(msg);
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
      memory,
      messages,
      resetConversation,
      voice,
    ]
  );

  handleTranscriptRef.current = processUserInput;

  const handleUploadImage = useCallback(
    async (file, question = '') => {
      if (isUploadingRef.current) return;
      isUploadingRef.current = true;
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
          mode: activeModeId,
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
        voice.speakText(summaryText);
        return true;
      } catch (err) {
        voice.setProcessing(false);
        const msg = err?.message ? `${visionCopy.uploadFailed} (${err.message})` : visionCopy.uploadFailed;
        appendTurn({
          role: 'assistant',
          headline: 'Image Analysis Error',
          text: msg,
          source: 'unavailable',
        });
        voice.speakText(msg);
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
        {/* ---- New Sticky Header ---- */}
        <SiteHeader
          language={language}
          onLanguageChange={setLanguage}
          highContrast={highContrast}
          onToggleHighContrast={() => setHighContrast((prev) => !prev)}
          textSize={textSize}
          onCycleTextSize={cycleTextSize}
          health={health}
          copy={copy}
          onScrollToVoice={() => scrollToRef(voiceRef)}
          onScrollToFeatures={() => scrollToRef(featuresRef)}
          onScrollToHow={() => scrollToRef(howRef)}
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

                <p className="hero-p">{copy.heroSubtitle}</p>

                <div className="hero-ctas">
                  <button
                    type="button"
                    className="btn-hero-primary"
                    onClick={() => voice.beginListening()}
                    aria-label={copy.startTalking}
                  >
                    <span aria-hidden="true">🎙</span>
                    <span>{copy.startTalking}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-hero-secondary"
                    onClick={() => scrollToRef(featuresRef)}
                  >
                    {copy.exploreFeatures}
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
                  language={language}
                  promptText={promptText}
                  onPromptChange={setPromptText}
                  onToggleHandsFree={() => voice.toggleHandsFree(copy.welcomeMessage)}
                  onSingleListen={
                    voice.voiceState === 'speaking' ? voice.interrupt : voice.beginListening
                  }
                  onStopListening={voice.stopListening}
                  onStopSpeaking={voice.stopSpeaking}
                  onRepeatLast={() => lastSpoken && voice.speakText(lastSpoken)}
                  onSlower={() => {
                    const rate = voice.adjustSpeechRate(-0.15);
                    voice.speakText(copy.speechRateAnnounce(rate));
                  }}
                  onFaster={() => {
                    const rate = voice.adjustSpeechRate(0.15);
                    voice.speakText(copy.speechRateAnnounce(rate));
                  }}
                  onNewConversation={resetConversation}
                  onHelp={() => processUserInput('help')}
                  onSubmitPrompt={processUserInput}
                  onOpenCamera={() => setActivePanel((prev) => (prev === 'camera' ? null : 'camera'))}
                  onOpenDemo={() => setActivePanel((prev) => (prev === 'demo' ? null : 'demo'))}
                  latestAssistantMessage={latestAssistantMessage}
                  canRepeat={Boolean(lastSpoken)}
                  hasMessages={messages.length > 0}
                  copy={copy}
                />
              </div>
            </div>
          </section>

          {/* ---- Dynamic Task Workspace & History ---- */}
          <div className="workspace-section">
            <div className="workspace-inner">
              <main>

                {/* Dynamic Active Task Workspace */}
                {activePanel && (
                  <section className="active-task-stage" aria-label={activePanel === 'demo' ? copy.demo : activeMode.title}>
                    <div className="task-stage-bar">
                      <span className="task-stage-kicker">
                        {activePanel === 'demo' ? copy.demo : activeMode.title}
                      </span>
                      <button
                        type="button"
                        className="btn-inline-speak"
                        onClick={() => setActivePanel(null)}
                      >
                        {copy.cancel}
                      </button>
                    </div>

                    {activePanel === 'camera' && (
                      <CameraVisionPanel
                        ref={cameraPanelRef}
                        activeMode={activeMode}
                        language={language}
                        onUploadImage={handleUploadImage}
                        onProgressSpeak={voice.speakText}
                        isBusy={voice.voiceState === 'processing'}
                        activeImage={lastUploadedImage}
                      />
                    )}
                    {activePanel === 'forms' && (
                      <VoiceFormPanel ref={voiceFormRef} language={language} onSpeak={voice.speakText} />
                    )}
                    {activePanel === 'safety' && (
                      <SafetyPanel
                        ref={safetyPanelRef}
                        language={language}
                        initialMessage={pendingSafetyMsg}
                        onSpeak={voice.speakText}
                      />
                    )}
                    {activePanel === 'memory' && (
                      <MemoryPanel memory={memory} language={language} onSpeak={voice.speakText} />
                    )}
                    {activePanel === 'sound' && (
                      <SoundAwarenessPanel language={language} onSpeak={voice.speakText} />
                    )}
                    {activePanel === 'demo' && (
                      <DemoPanel language={language} banner={copy.demoBanner} onSpeak={voice.speakText} />
                    )}
                  </section>
                )}

                {/* Conversation History */}
                <ConversationFeed
                  messages={messages}
                  onReadAloud={voice.speakText}
                  copy={copy}
                  language={language}
                />

                {/* Collapsible Task Launcher */}
                <section className="conversation-drawer" aria-labelledby="capabilities-heading">
                  <div className="conversation-drawer-bar">
                    <button
                      type="button"
                      className="drawer-toggle-btn"
                      aria-expanded={workflowsOpen}
                      aria-controls="guided-workflows-body"
                      onClick={() => setWorkflowsOpen((prev) => !prev)}
                    >
                      <span id="capabilities-heading" className="panel-title">
                        {copy.quickTasksHeading}
                      </span>
                      <span className="meta-tag">{copy.quickTasksHint}</span>
                      <span className="drawer-chevron" aria-hidden="true">
                        {workflowsOpen ? copy.hideHistory : copy.showHistory}
                      </span>
                    </button>
                  </div>

                  {workflowsOpen && (
                    <div id="guided-workflows-body" style={{ padding: '0 1.2rem 1.2rem' }}>
                      <div className="mode-pills-row" role="group" aria-label={copy.quickTasksHeading}>
                        {FEATURE_MODES.map((mode) => {
                          const localized = getModeMeta(mode.id, language);
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              className="mode-chip-btn"
                              aria-pressed={activeModeId === mode.id && activePanel === mode.panel}
                              onClick={() => handleModeSelect(mode.id)}
                            >
                              <span className="mode-chip-head">
                                <FeatureIcon name={mode.icon} />
                                <span className="mode-chip-title">{localized.title}</span>
                              </span>
                              <span className="mode-chip-hint">{localized.shortHint}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              </main>
            </div>
          </div>

          {/* ---- Feature Discovery Section ---- */}
          <section ref={featuresRef} className="features-section" aria-labelledby="features-heading">
            <p className="section-eyebrow">{sectionLabels.featuresEyebrow}</p>
            <h2 id="features-heading" className="section-h2">{sectionLabels.featuresH2}</h2>
            <p className="section-desc">{sectionLabels.featuresDesc}</p>
            <FeatureGrid
              language={language}
              onModeSelect={handleModeSelect}
            />
          </section>

          {/* ---- How It Works ---- */}
          <section ref={howRef} className="how-section" aria-labelledby="how-heading">
            <div className="how-inner">
              <p className="section-eyebrow">{sectionLabels.howEyebrow}</p>
              <h2 id="how-heading" className="section-h2">{sectionLabels.howH2}</h2>
              <div className="how-steps">
                {howSteps.map((step, i) => (
                  <div key={i} className="how-step">
                    <div className="how-step-num" aria-hidden="true">{i + 1}</div>
                    <h3 className="how-step-title">{step.title}</h3>
                    <p className="how-step-desc">{step.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ---- Capability Indicators ---- */}
          <section className="capability-section" aria-labelledby="capability-heading">
            <p className="section-eyebrow">{sectionLabels.capabilityEyebrow}</p>
            <h2 id="capability-heading" className="section-h2">{sectionLabels.capabilityH2}</h2>
            <div className="capability-cards">
              {capabilities.map((cap, i) => (
                <div key={i} className="capability-card">
                  <span className={`capability-badge ${cap.type}`}>
                    {cap.type === 'local'
                      ? sectionLabels.localBadge
                      : cap.type === 'ai'
                        ? sectionLabels.aiBadge
                        : sectionLabels.expBadge}
                  </span>
                  <h3 className="capability-card-title">{cap.title}</h3>
                  <p className="capability-card-desc">{cap.desc}</p>
                </div>
              ))}
            </div>
          </section>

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
