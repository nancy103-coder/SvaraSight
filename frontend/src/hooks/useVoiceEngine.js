import { useCallback, useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../data/modes';
import { synthesizeSpeech } from '../services/api';

const HANDS_FREE_STORAGE_KEY = 'svarasight_hands_free_opt_in';
const SPEECH_RATE_STORAGE_KEY = 'svarasight_speech_rate';
const MAX_TRANSIENT_RETRIES = 3;

function sanitizeForSpeech(text) {
  return (text || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^(?:overall scene|immediate surroundings|people and movement|important details|safety and obstacles|follow-up)\s*:\s*/gim, '')
    .trim();
}

function splitForSpeech(text, maxChunkLength = 260) {
  const cleaned = sanitizeForSpeech(text).replace(/\s+/g, ' ').trim();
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

function scoreVoice(voice, lowerLocale, langPrefix) {
  const vLang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  let score = 0;

  if (vLang === lowerLocale) score += 100;
  else if (vLang.startsWith(`${langPrefix}-`)) score += 70;
  else if (vLang === langPrefix) score += 50;
  else return -1;

  if (/\b(natural|neural|online)\b/.test(name)) score += 40;
  if (/\b(google|microsoft)\b/.test(name)) score += 20;
  if (/\b(espeak|festival)\b/.test(name)) score -= 30;
  if (voice.localService === false) score += 5;

  return score;
}

function selectVoiceForLocale(voices, locale) {
  if (!voices || voices.length === 0) return null;
  const lowerLocale = locale.toLowerCase();
  const langPrefix = lowerLocale.split('-')[0];

  let bestVoice = null;
  let bestScore = -1;
  for (const voice of voices) {
    const score = scoreVoice(voice, lowerLocale, langPrefix);
    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }
  return bestVoice;
}

function getVoiceMessages(language) {
  if (language === 'hi') {
    return {
      micDenied:
        'माइक्रोफ़ोन अनुमति अस्वीकार की गई। ब्राउज़र सेटिंग में अनुमति दें या नीचे टाइप करें।',
      httpsRequired:
        'मोबाइल पर माइक्रोफ़ोन के लिए HTTPS आवश्यक है। कृपया साइट को https:// से खोलें।',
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
    httpsRequired:
      'Microphone access on mobile requires HTTPS. Please open this site over https:// or localhost.',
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
    return Number.isFinite(saved) && saved >= 0.65 && saved <= 1.35 ? saved : 0.98;
  });
  // Language support warnings & TTS provider state
  const [asrLocaleSupported, setAsrLocaleSupported] = useState(true);
  const [ttsVoiceAvailable, setTtsVoiceAvailable] = useState(true);
  const [ttsStatus, setTtsStatus] = useState('idle'); // 'idle' | 'sarvam' | 'fallback'
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  const SILENT_WAV_DATA_URI =
    'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  const recognitionRef = useRef(null);
  const handsFreeRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const manualStopRef = useRef(false);
  const userPausedRef = useRef(false);
  const speechTokenRef = useRef(0);
  const retryCountRef = useRef(0);
  const consecutiveEmptyEndsRef = useRef(0);
  const lastTranscriptRef = useRef({ text: '', at: 0 });
  const lastSpokenRef = useRef({ text: '', at: 0 });
  const voicesRef = useRef([]);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const ttsAbortRef = useRef(null);
  const audioUnlockedRef = useRef(false);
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

  const getSharedAudio = useCallback(() => {
    if (typeof Audio === 'undefined') return null;
    if (!audioRef.current) {
      const el = new Audio();
      el.setAttribute('playsinline', '');
      el.preload = 'auto';
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const unlockAudio = useCallback(() => {
    if (audioUnlockedRef.current) return;
    const el = getSharedAudio();
    if (!el) return;
    audioUnlockedRef.current = true;
    setAudioUnlocked(true);
    try {
      el.src = SILENT_WAV_DATA_URI;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            el.pause();
            el.currentTime = 0;
          })
          .catch(() => {
            // Browser may still require another tap if blocked
          });
      }
    } catch {
      // Ignore unlock errors
    }
  }, [getSharedAudio]);

  const ensureMicrophone = useCallback(async () => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setMicPermission('unsupported');
      setVoiceError(voiceMsgsRef.current.httpsRequired);
      setVoiceState('error');
      return false;
    }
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
        const now = Date.now();
        if (
          lastTranscriptRef.current.text === finalText.toLowerCase() &&
          now - lastTranscriptRef.current.at < 1800
        ) {
          setInterimTranscript('');
          return;
        }
        lastTranscriptRef.current = { text: finalText.toLowerCase(), at: now };
        consecutiveEmptyEndsRef.current = 0;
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
        consecutiveEmptyEndsRef.current += 1;
        if (consecutiveEmptyEndsRef.current > 6) {
          userPausedRef.current = true;
          setVoiceState('paused');
          return;
        }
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

  const stopAudioPlayback = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
  }, [ttsSupported]);

  const speakSequence = useCallback(
    (items, { startIndex = 0, force = false, onItemStart, onComplete } = {}) => {
      const cleanedItems = (Array.isArray(items) ? items : [items])
        .map((item) => sanitizeForSpeech(item))
        .filter(Boolean);
      if (cleanedItems.length === 0) return;

      const safeStart = Math.max(0, Math.min(startIndex, cleanedItems.length - 1));
      const firstNormalized = cleanedItems[safeStart].replace(/\s+/g, ' ').trim();
      const now = Date.now();
      if (
        !force &&
        cleanedItems.length === 1 &&
        lastSpokenRef.current.text === firstNormalized &&
        now - lastSpokenRef.current.at < 2500
      ) {
        return;
      }
      lastSpokenRef.current = { text: firstNormalized, at: now };

      stopRecognition();
      const token = speechTokenRef.current + 1;
      speechTokenRef.current = token;
      stopAudioPlayback();

      const finishAllSpeech = (completed = true) => {
        if (speechTokenRef.current !== token) return;
        isSpeakingRef.current = false;
        if (completed) {
          onComplete?.();
        }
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

      const speakWithBrowserFallback = (textToSpeak, onDone) => {
        if (speechTokenRef.current !== token) return;
        setTtsStatus('fallback');
        if (!ttsSupported) {
          onDone();
          return;
        }
        const chunks = splitForSpeech(textToSpeak);
        if (chunks.length === 0) {
          onDone();
          return;
        }
        const voices = window.speechSynthesis.getVoices() || voicesRef.current;
        voicesRef.current = voices;
        const matchedVoice = selectVoiceForLocale(voices, activeLocale);

        if (voices.length > 0 && !matchedVoice && language !== 'en') {
          setTtsVoiceAvailable(false);
          onDone();
          return;
        }

        const speakChunkAt = (chunkIdx) => {
          if (speechTokenRef.current !== token) return;
          if (chunkIdx >= chunks.length) {
            onDone();
            return;
          }
          const utterance = new SpeechSynthesisUtterance(chunks[chunkIdx]);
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
            speakChunkAt(chunkIdx + 1);
          };
          utterance.onerror = (evt) => {
            if (import.meta.env.DEV) {
              console.warn('Browser TTS playback error:', evt?.error || evt);
            }
            if (speechTokenRef.current !== token) return;
            onDone();
          };
          window.speechSynthesis.speak(utterance);
        };

        window.setTimeout(() => {
          if (speechTokenRef.current !== token) return;
          speakChunkAt(0);
        }, 45);
      };

      const playItemAt = (index) => {
        if (speechTokenRef.current !== token) return;
        if (index >= cleanedItems.length) {
          finishAllSpeech(true);
          return;
        }

        const textToSpeak = cleanedItems[index];
        onItemStart?.(index);

        const controller = new AbortController();
        ttsAbortRef.current = controller;
        isSpeakingRef.current = true;
        setVoiceState('speaking');

        synthesizeSpeech({
          text: textToSpeak,
          language,
          pace: speechRate,
          signal: controller.signal,
        })
          .then((blob) => {
            if (speechTokenRef.current !== token || controller.signal.aborted) return;
            setTtsStatus('sarvam');
            const url = URL.createObjectURL(blob);
            audioUrlRef.current = url;
            const audio = getSharedAudio() || new Audio();
            audioRef.current = audio;
            audio.src = url;

            audio.onended = () => {
              if (audioUrlRef.current === url) {
                URL.revokeObjectURL(url);
                audioUrlRef.current = null;
              }
              playItemAt(index + 1);
            };

            audio.onerror = (evt) => {
              if (import.meta.env.DEV) {
                console.warn('Sarvam audio element error, falling back to browser TTS:', evt);
              }
              if (audioUrlRef.current === url) {
                URL.revokeObjectURL(url);
                audioUrlRef.current = null;
              }
              speakWithBrowserFallback(textToSpeak, () => playItemAt(index + 1));
            };

            audio.play().catch((playErr) => {
              if (import.meta.env.DEV) {
                console.warn('Audio play() blocked/failed, falling back to browser TTS:', playErr);
              }
              speakWithBrowserFallback(textToSpeak, () => playItemAt(index + 1));
            });
          })
          .catch((err) => {
            if (err?.name === 'AbortError' || speechTokenRef.current !== token) {
              return;
            }
            if (import.meta.env.DEV) {
              console.warn('Sarvam TTS API error, falling back to browser TTS:', err?.status, err?.message);
            }
            speakWithBrowserFallback(textToSpeak, () => playItemAt(index + 1));
          });
      };

      playItemAt(safeStart);
    },
    [activeLocale, language, speechRate, stopAudioPlayback, stopRecognition, ttsSupported]
  );

  const speakText = useCallback(
    (text, { force = false } = {}) => {
      if (!text) return;
      speakSequence([text], { force });
    },
    [speakSequence]
  );

  const stopSpeaking = useCallback(() => {
    speechTokenRef.current += 1;
    stopAudioPlayback();
    isSpeakingRef.current = false;
    if (handsFreeRef.current && !isProcessingRef.current && !userPausedRef.current) {
      window.setTimeout(() => startRecognitionRef.current(), 180);
    } else {
      setVoiceState(handsFreeRef.current && !userPausedRef.current ? 'paused' : 'idle');
    }
  }, [stopAudioPlayback]);

  const interrupt = useCallback(async () => {
    speechTokenRef.current += 1;
    stopAudioPlayback();
    isSpeakingRef.current = false;
    userPausedRef.current = false;
    const allowed = await ensureMicrophone();
    if (!allowed) return;
    window.setTimeout(() => startRecognitionRef.current(), 80);
  }, [ensureMicrophone, stopAudioPlayback]);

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
    unlockAudio();
    if (!speechSupported) {
      setVoiceError(voiceMsgsRef.current.asrUnsupported);
      setVoiceState('error');
      return false;
    }
    const allowed = await ensureMicrophone();
    if (!allowed) return false;
    return startRecognition();
  }, [ensureMicrophone, speechSupported, startRecognition, unlockAudio]);

  const toggleHandsFree = useCallback(
    async (welcomeMessage) => {
      unlockAudio();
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
      stopAudioPlayback();
    };
  }, [stopAudioPlayback, stopRecognition]);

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
    ttsStatus,
    audioUnlocked,
    unlockAudio,
    toggleHandsFree,
    beginListening,
    stopListening,
    speakText,
    speakSequence,
    stopSpeaking,
    interrupt,
    setProcessing,
    adjustSpeechRate,
  };
}
