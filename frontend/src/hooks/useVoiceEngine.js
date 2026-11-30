import { useCallback, useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../data/modes';

const HANDS_FREE_STORAGE_KEY = 'svarasight_hands_free_opt_in';
const SPEECH_RATE_STORAGE_KEY = 'svarasight_speech_rate';
const MAX_TRANSIENT_RETRIES = 3;

function splitForSpeech(text, maxChunkLength = 220) {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkLength) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?।])\s+/);
  const chunks = [];
  let current = '';

  for (const sentence of sentences) {
    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChunkLength) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function selectVoiceForLocale(voices, locale) {
  if (!voices || voices.length === 0) return null;
  const lowerLocale = locale.toLowerCase();
  const langPrefix = lowerLocale.split('-')[0];
  return (
    voices.find((v) => v.lang?.toLowerCase() === lowerLocale) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(`${langPrefix}-`)) ||
    voices.find((v) => v.lang?.toLowerCase() === langPrefix) ||
    null
  );
}

function getVoiceMessages(language) {
  if (language === 'kn') {
    return {
      micDenied:
        'ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅನುಮತಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
      asrUnsupported:
        'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಬೆಂಬಲಿತವಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
      localeUnsupported:
        'ಈ ಬ್ರೌಸರ್ ಕನ್ನಡ (kn-IN) ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆಯನ್ನು ಬೆಂಬಲಿಸುವುದಿಲ್ಲ. ದಯವಿಟ್ಟು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ ಅಥವಾ Google Chrome ಬಳಸಿ.',
      handsFreeUnsupported:
        'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಹ್ಯಾಂಡ್ಸ್-ಫ್ರೀ ಕೇಳುವಿಕೆ ಬೆಂಬಲಿತವಾಗಿಲ್ಲ. ನೀವು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಬಹುದು.',
      startFailed: 'ಕೇಳಲು ಪ್ರಾರಂಭಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
      genericError: (err) =>
        `ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಸಮಸ್ಯೆ (${err}). ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಆರ್ಬ್ ಒತ್ತಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.`,
    };
  }
  if (language === 'hi') {
    return {
      micDenied:
        'माइक्रोफ़ोन अनुमति अस्वीकार की गई। ब्राउज़र सेटिंग में अनुमति दें या नीचे टाइप करें।',
      asrUnsupported:
        'इस ब्राउज़र में वाक् पहचान समर्थित नहीं है। कृपया नीचे टाइप करें।',
      localeUnsupported:
        'यह ब्राउज़र हिंदी (hi-IN) वाक् पहचान का समर्थन नहीं करता। कृपया नीचे टाइप करें या Google Chrome उपयोग करें।',
      handsFreeUnsupported:
        'इस ब्राउज़र में हैंड्स-फ़्री सुनना समर्थित नहीं है। आप नीचे टाइप कर सकते हैं।',
      startFailed: 'सुनना शुरू नहीं हो सका। फिर प्रयास करें या टाइप करें।',
      genericError: (err) =>
        `वाक् पहचान समस्या (${err})। पुनः प्रयास के लिए ऑर्ब दबाएं या टाइप करें।`,
    };
  }
  return {
    micDenied:
      'Microphone permission was denied. Allow the microphone for this site in browser settings, or type below.',
    asrUnsupported:
      'Speech recognition is not supported in this browser. Type your request instead.',
    localeUnsupported:
      'This browser does not support speech recognition for the selected language. Please type below or use Google Chrome.',
    handsFreeUnsupported:
      'Hands-free listening is not supported in this browser. You can still type, and speech playback may work.',
    startFailed: 'Could not start listening. Try again, or type your request.',
    genericError: (err) =>
      `Voice recognition issue (${err}). Tap the orb to retry or type below.`,
  };
}

export function useVoiceEngine({ language, onTranscript }) {
  const [voiceState, setVoiceState] = useState('idle');
  const [handsFree, setHandsFree] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [micPermission, setMicPermission] = useState('unknown');
  const [speechRate, setSpeechRate] = useState(() => {
    const saved = Number(localStorage.getItem(SPEECH_RATE_STORAGE_KEY));
    return Number.isFinite(saved) && saved >= 0.65 && saved <= 1.4 ? saved : 0.98;
  });
  // Language support warnings
  const [asrLocaleSupported, setAsrLocaleSupported] = useState(true);
  const [ttsVoiceAvailable, setTtsVoiceAvailable] = useState(true);

  const recognitionRef = useRef(null);
  const handsFreeRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const manualStopRef = useRef(false);
  const userPausedRef = useRef(false);
  const speechTokenRef = useRef(0);
  const retryCountRef = useRef(0);
  const voicesRef = useRef([]);
  const onTranscriptRef = useRef(onTranscript);
  const startRecognitionRef = useRef(() => false);
  onTranscriptRef.current = onTranscript;

  const SpeechRecognitionClass =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const speechSupported = Boolean(SpeechRecognitionClass);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const activeLocale =
    (LANGUAGES.find((item) => item.code === language) || LANGUAGES[0]).speechLocale;

  const prevLocaleRef = useRef(activeLocale);
  const voiceMsgs = getVoiceMessages(language);
  const voiceMsgsRef = useRef(voiceMsgs);
  voiceMsgsRef.current = voiceMsgs;

  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  useEffect(() => {
    if (!ttsSupported) return undefined;
    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      voicesRef.current = voices;
      if (voices.length === 0) {
        // Voices may still be loading asynchronously until voiceschanged fires.
        setTtsVoiceAvailable(true);
        return;
      }
      const matched = selectVoiceForLocale(voices, activeLocale);
      setTtsVoiceAvailable(Boolean(matched));
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [ttsSupported, activeLocale]);

  useEffect(() => {
    setAsrLocaleSupported(Boolean(SpeechRecognitionClass));
  }, [SpeechRecognitionClass, activeLocale]);

  const stopRecognition = useCallback(() => {
    manualStopRef.current = true;
    try {
      recognitionRef.current?.stop();
    } catch {
      // Already stopped.
    }
  }, []);

  const ensureMicrophone = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicPermission(speechSupported ? 'unknown' : 'unsupported');
      return speechSupported;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicPermission('granted');
      setVoiceError('');
      return true;
    } catch {
      setMicPermission('denied');
      setHandsFree(false);
      handsFreeRef.current = false;
      localStorage.setItem(HANDS_FREE_STORAGE_KEY, 'false');
      setVoiceError(voiceMsgsRef.current.micDenied);
      setVoiceState('error');
      return false;
    }
  }, [speechSupported]);

  const startRecognition = useCallback(() => {
    if (!SpeechRecognitionClass) {
      setVoiceError(voiceMsgsRef.current.asrUnsupported);
      setVoiceState('error');
      return false;
    }
    if (isSpeakingRef.current || isProcessingRef.current) {
      return false;
    }

    userPausedRef.current = false;

    try {
      recognitionRef.current?.abort?.();
    } catch {
      // Ignore abort errors.
    }

    const recognition = new SpeechRecognitionClass();
    recognition.lang = activeLocale;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    manualStopRef.current = false;

    recognition.onstart = () => {
      retryCountRef.current = 0;
      setVoiceError('');
      setVoiceState('listening');
    };

    recognition.onresult = (event) => {
      let combined = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        combined += event.results[i][0].transcript;
      }
      setInterimTranscript(combined);

      const lastResult = event.results[event.results.length - 1];
      if (lastResult?.isFinal && combined.trim()) {
        const finalText = combined.trim();
        setInterimTranscript('');
        manualStopRef.current = true;
        try {
          recognition.stop();
        } catch {
          // Ignore.
        }
        onTranscriptRef.current?.(finalText);
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'aborted' || event.error === 'no-speech') return;
      if (event.error === 'language-not-supported') {
        manualStopRef.current = true;
        setAsrLocaleSupported(false);
        setVoiceError(voiceMsgsRef.current.localeUnsupported);
        setVoiceState('error');
        return;
      }
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setMicPermission('denied');
        setHandsFree(false);
        handsFreeRef.current = false;
        localStorage.setItem(HANDS_FREE_STORAGE_KEY, 'false');
        setVoiceError(voiceMsgsRef.current.micDenied);
        setVoiceState('error');
        return;
      }
      if (event.error === 'network' && handsFreeRef.current && retryCountRef.current < MAX_TRANSIENT_RETRIES) {
        retryCountRef.current += 1;
        return;
      }
      setVoiceError(voiceMsgsRef.current.genericError(event.error));
      setVoiceState('error');
    };

    recognition.onend = () => {
      setInterimTranscript('');
      if (userPausedRef.current) {
        setVoiceState(handsFreeRef.current ? 'paused' : 'idle');
        return;
      }
      if (
        handsFreeRef.current &&
        !manualStopRef.current &&
        !isSpeakingRef.current &&
        !isProcessingRef.current
      ) {
        window.setTimeout(() => {
          if (
            handsFreeRef.current &&
            !userPausedRef.current &&
            !isSpeakingRef.current &&
            !isProcessingRef.current
          ) {
            startRecognitionRef.current();
          }
        }, 300);
      } else if (!isSpeakingRef.current && !isProcessingRef.current) {
        setVoiceState((prev) => (prev === 'error' ? 'error' : handsFreeRef.current ? 'paused' : 'idle'));
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      return true;
    } catch {
      setVoiceState('error');
      setVoiceError(voiceMsgsRef.current.startFailed);
      return false;
    }
  }, [SpeechRecognitionClass, activeLocale]);

  useEffect(() => {
    startRecognitionRef.current = startRecognition;
  }, [startRecognition]);

  // Only when activeLocale changes: abort any old-locale recognition instance and
  // restart with the new locale if hands-free is actively listening.
  useEffect(() => {
    if (prevLocaleRef.current === activeLocale) return undefined;
    prevLocaleRef.current = activeLocale;
    setVoiceError('');

    if (!isSpeakingRef.current && !isProcessingRef.current) {
      try {
        recognitionRef.current?.abort?.();
      } catch { /* ignore */ }
    }
    if (
      handsFreeRef.current &&
      !userPausedRef.current &&
      !isSpeakingRef.current &&
      !isProcessingRef.current
    ) {
      stopRecognition();
      const timer = window.setTimeout(() => {
        if (handsFreeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
          startRecognitionRef.current();
        }
      }, 180);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [activeLocale, stopRecognition]);

  const stopListening = useCallback(() => {
    userPausedRef.current = true;
    stopRecognition();
    setInterimTranscript('');
    setVoiceState(handsFreeRef.current ? 'paused' : 'idle');
  }, [stopRecognition]);

  const speakText = useCallback(
    (text) => {
      if (!text) return;
      if (!ttsSupported) return;

      stopRecognition();
      const token = speechTokenRef.current + 1;
      speechTokenRef.current = token;
      window.speechSynthesis.cancel();

      const chunks = splitForSpeech(text);
      if (chunks.length === 0) return;

      const voices = window.speechSynthesis.getVoices() || voicesRef.current;
      voicesRef.current = voices;
      const matchedVoice = selectVoiceForLocale(voices, activeLocale);

      // Do not silently use an English voice when the user selected Kannada/Hindi and no
      // matching TTS voice is installed in the browser/OS.
      if (voices.length > 0 && !matchedVoice && language !== 'en') {
        setTtsVoiceAvailable(false);
        isSpeakingRef.current = false;
        if (handsFreeRef.current && !isProcessingRef.current && !userPausedRef.current) {
          window.setTimeout(() => startRecognitionRef.current(), 220);
        } else if (!isProcessingRef.current) {
          setVoiceState(handsFreeRef.current ? 'paused' : 'idle');
        }
        return;
      }

      const finishAllSpeech = () => {
        if (speechTokenRef.current !== token) return;
        isSpeakingRef.current = false;
        if (handsFreeRef.current && !isProcessingRef.current && !userPausedRef.current) {
          window.setTimeout(() => {
            if (speechTokenRef.current !== token) return;
            if (handsFreeRef.current && !isProcessingRef.current && !userPausedRef.current) {
              startRecognitionRef.current();
            }
          }, 320);
        } else if (!isProcessingRef.current) {
          setVoiceState(handsFreeRef.current ? 'paused' : 'idle');
        }
      };

      const speakChunkAt = (index) => {
        if (speechTokenRef.current !== token) return;
        if (index >= chunks.length) {
          finishAllSpeech();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.lang = activeLocale;
        utterance.rate = speechRate;
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }

        utterance.onstart = () => {
          if (speechTokenRef.current !== token) return;
          isSpeakingRef.current = true;
          setVoiceState('speaking');
        };

        utterance.onend = () => {
          if (speechTokenRef.current !== token) return;
          speakChunkAt(index + 1);
        };

        utterance.onerror = () => {
          if (speechTokenRef.current !== token) return;
          finishAllSpeech();
        };

        window.speechSynthesis.speak(utterance);
      };

      // Chrome sometimes drops an utterance spoken immediately after cancel().
      window.setTimeout(() => {
        if (speechTokenRef.current !== token) return;
        speakChunkAt(0);
      }, 45);
    },
    [activeLocale, language, speechRate, stopRecognition, ttsSupported]
  );

  const stopSpeaking = useCallback(() => {
    speechTokenRef.current += 1;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    isSpeakingRef.current = false;
    if (handsFreeRef.current && !isProcessingRef.current && !userPausedRef.current) {
      window.setTimeout(() => startRecognitionRef.current(), 180);
    } else {
      setVoiceState(handsFreeRef.current && !userPausedRef.current ? 'paused' : 'idle');
    }
  }, [ttsSupported]);

  const interrupt = useCallback(async () => {
    speechTokenRef.current += 1;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    isSpeakingRef.current = false;
    userPausedRef.current = false;
    const allowed = await ensureMicrophone();
    if (!allowed) return;
    window.setTimeout(() => startRecognitionRef.current(), 80);
  }, [ensureMicrophone, ttsSupported]);

  const setProcessing = useCallback((busy) => {
    isProcessingRef.current = busy;
    if (busy) {
      stopRecognition();
      setVoiceState('processing');
    } else if (!isSpeakingRef.current) {
      if (handsFreeRef.current && !userPausedRef.current) {
        window.setTimeout(() => startRecognitionRef.current(), 250);
      } else {
        setVoiceState(handsFreeRef.current ? 'paused' : 'idle');
      }
    }
  }, [stopRecognition]);

  const beginListening = useCallback(async () => {
    if (!speechSupported) {
      setVoiceError(voiceMsgsRef.current.asrUnsupported);
      setVoiceState('error');
      return false;
    }
    const allowed = await ensureMicrophone();
    if (!allowed) return false;
    return startRecognition();
  }, [ensureMicrophone, speechSupported, startRecognition]);

  const toggleHandsFree = useCallback(
    async (welcomeMessage) => {
      if (handsFreeRef.current) {
        setHandsFree(false);
        handsFreeRef.current = false;
        userPausedRef.current = false;
        localStorage.setItem(HANDS_FREE_STORAGE_KEY, 'false');
        stopRecognition();
        setVoiceState('idle');
        return;
      }

      if (!speechSupported) {
        setVoiceError(voiceMsgsRef.current.handsFreeUnsupported);
        setVoiceState('error');
        return;
      }

      const allowed = await ensureMicrophone();
      if (!allowed) return;

      setHandsFree(true);
      handsFreeRef.current = true;
      userPausedRef.current = false;
      localStorage.setItem(HANDS_FREE_STORAGE_KEY, 'true');
      if (welcomeMessage && ttsSupported) {
        speakText(welcomeMessage);
      } else {
        startRecognition();
      }
    },
    [ensureMicrophone, speakText, speechSupported, startRecognition, stopRecognition, ttsSupported]
  );

  const adjustSpeechRate = useCallback((delta) => {
    let updated = 0.98;
    setSpeechRate((prev) => {
      updated = Math.min(1.4, Math.max(0.65, Number((prev + delta).toFixed(2))));
      localStorage.setItem(SPEECH_RATE_STORAGE_KEY, String(updated));
      return updated;
    });
    return updated;
  }, []);

  useEffect(() => {
    const optedIn = localStorage.getItem(HANDS_FREE_STORAGE_KEY) === 'true';
    if (!optedIn || !speechSupported || !navigator.permissions?.query) return undefined;

    let cancelled = false;
    navigator.permissions
      .query({ name: 'microphone' })
      .then((status) => {
        if (cancelled || status.state !== 'granted') return;
        setMicPermission('granted');
        setHandsFree(true);
        handsFreeRef.current = true;
        startRecognitionRef.current();
      })
      .catch(() => {
        // Permission query is unsupported. Wait for an explicit user action.
      });

    return () => {
      cancelled = true;
    };
  }, [speechSupported]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') {
        stopRecognition();
        return;
      }
      if (
        handsFreeRef.current &&
        !userPausedRef.current &&
        !isSpeakingRef.current &&
        !isProcessingRef.current
      ) {
        startRecognitionRef.current();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [stopRecognition]);

  useEffect(() => {
    return () => {
      stopRecognition();
      speechTokenRef.current += 1;
      if (ttsSupported) window.speechSynthesis.cancel();
    };
  }, [stopRecognition, ttsSupported]);

  return {
    voiceState,
    handsFree,
    interimTranscript,
    voiceError,
    micPermission,
    speechRate,
    speechSupported,
    ttsSupported,
    asrLocaleSupported,
    ttsVoiceAvailable,
    toggleHandsFree,
    beginListening,
    stopListening,
    speakText,
    stopSpeaking,
    interrupt,
    setProcessing,
    adjustSpeechRate,
  };
}
