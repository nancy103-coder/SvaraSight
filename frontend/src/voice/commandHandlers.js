/**
 * Modular command handlers for local voice intents.
 * Returns { handled, silent?, headline?, spokenResponse?, modeSwitch?, openPanel?, restartForm?, analyzeMessage? }.
 */

const HELP_TEXT = {
  en: 'You can use Seeing Assistant, ScamShield, or Document Reader. Say: What is around me, Find my keys, Read this document, Check if this message is a scam, Pause reading, Continue reading, Stop, or Speak in Hindi.',
  hi: 'आप सीइंग असिस्टेंट, स्कैम शील्ड या डॉक्यूमेंट रीडर उपयोग कर सकते हैं। कहें: मेरे आसपास क्या है, दस्तावेज़ पढ़ो, स्कैम जांचो, पढ़ना रोको, जारी रखो, या अंग्रेज़ी में बोलो।',
};

const COPY = {
  en: {
    nothingToRepeat: 'There is no previous assistant response to repeat yet.',
    rateUpdated: (r) => `Speech rate updated to ${r.toFixed(2)}x.`,
    newChat: 'Started a new session. How can I help you?',
    cancelled: 'Returned to Home. Choose Seeing Assistant, ScamShield, or Document Reader.',
    soundStart:
      'Opened experimental sound awareness. It measures loudness only while active and cannot identify specific sounds.',
    soundStop: 'Sound awareness stopped.',
    memorySaved: (txt) =>
      `Saved on this device only: ${txt}. Ask where did I keep it whenever you need it.`,
    memoryMissing: (q) => `I could not find any saved memory matching "${q}" on this device.`,
    memoryFound: (top) => `Here is what you saved: ${top}.`,
    seeing:
      'Camera and upload are ready. Capture or upload an image. If an AI vision key is configured, I will describe the scene; otherwise I will read only OCR text.',
    document:
      'Document Reader is ready. Capture or upload a bill, letter, or prescription. I will read extracted OCR text and any visible dates or totals.',
    shopping:
      'Smart Shopping is ready. Capture or upload a product label or receipt. Printed text and prices come from OCR; visual identification requires an AI vision key.',
    transport:
      'Public Transport is ready. Capture a bus board or sign. I will read visible numbers and words without guessing live schedules.',
    forms:
      'Voice Form started. I will ask one question at a time and confirm before finishing. Nothing is submitted externally. What is your full name?',
    safety:
      'Scam Shield is ready. Paste or speak a suspicious message. I will highlight common scam indicators without claiming a link is verified safe.',
  },
  hi: {
    nothingToRepeat: 'दोहराने के लिए अभी कोई पिछला उत्तर नहीं है।',
    rateUpdated: (r) => `बोलने की गति ${r.toFixed(2)}x पर सेट की गई।`,
    newChat: 'नया सत्र शुरू किया गया। मैं आपकी क्या मदद कर सकता हूँ?',
    cancelled: 'होम पर वापस आ गए हैं। सीइंग असिस्टेंट, स्कैम शील्ड या डॉक्यूमेंट रीडर चुनें।',
    soundStart: 'प्रायोगिक ध्वनि जागरूकता खोली गई। यह केवल आवाज़ की तीव्रता मापती है।',
    soundStop: 'ध्वनि जागरूकता बंद कर दी गई।',
    memorySaved: (txt) => `केवल इस डिवाइस पर सहेजा गया: ${txt}।`,
    memoryMissing: (q) => `"${q}" से जुड़ी कोई सहेजी गई मेमोरी नहीं मिली।`,
    memoryFound: (top) => `आपने यह सहेजा था: ${top}।`,
    seeing: 'कैमरा और अपलोड तैयार है। फ़ोटो लें या अपलोड करें।',
    document: 'डॉक्यूमेंट रीडर तैयार है। बिल, पत्र या पर्ची की फ़ोटो अपलोड करें।',
    shopping: 'स्मार्ट शॉपिंग तैयार है। उत्पाद लेबल या रसीद की फ़ोटो अपलोड करें।',
    transport: 'सार्वजनिक परिवहन तैयार है। बस बोर्ड की फ़ोटो अपलोड करें।',
    forms: 'वॉइस फॉर्म शुरू हो गया है। कुछ भी बाहर नहीं भेजा जाएगा। आपका पूरा नाम क्या है?',
    safety: 'स्कैम शील्ड तैयार है। संदिग्ध संदेश बोलें या पेस्ट करें।',
  },
};

const HEADLINES = {
  en: {
    repeat: 'Repeat',
    rate: 'Speech Rate',
    language: 'Language',
    help: 'Voice Commands',
    newChat: 'New Session',
    main: 'Main Assistant',
    sound: 'Sound Awareness',
    memory: 'Personal Memory',
    seeing: 'Seeing Assistant',
    document: 'Document Reader',
    shopping: 'Smart Shopping',
    transport: 'Public Transport',
    forms: 'Voice Forms',
    safety: 'Scam Shield',
    demo: 'Guided Demo',
  },
  hi: {
    repeat: 'दोहराएं',
    rate: 'बोलने की गति',
    language: 'भाषा',
    help: 'वॉइस कमांड',
    newChat: 'नया सत्र',
    main: 'मुख्य सहायक',
    sound: 'ध्वनि जागरूकता',
    memory: 'पर्सनल मेमोरी',
    seeing: 'सीइंग असिस्टेंट',
    document: 'डॉक्यूमेंट रीडर',
    shopping: 'स्मार्ट शॉपिंग',
    transport: 'सार्वजनिक परिवहन',
    forms: 'वॉइस फॉर्म',
    safety: 'स्कैम शील्ड',
    demo: 'निर्देशित डेमो',
  },
};

export function createCommandHandlers(ctx) {
  const t = COPY[ctx.language] || COPY.en;
  const h = HEADLINES[ctx.language] || HEADLINES.en;

  return {
    stop_speaking: () => {
      ctx.stopSpeaking();
      return { handled: true, silent: true };
    },

    interrupt: () => {
      ctx.interrupt?.();
      return { handled: true, silent: true };
    },

    repeat_last: () => {
      if (!ctx.lastSpoken) {
        return {
          handled: true,
          headline: h.repeat,
          spokenResponse: t.nothingToRepeat,
        };
      }
      ctx.speakText(ctx.lastSpoken);
      return { handled: true, silent: true };
    },

    speak_slower: () => {
      const nextRate = ctx.adjustSpeechRate(-0.15);
      return {
        handled: true,
        headline: h.rate,
        spokenResponse: t.rateUpdated(nextRate),
      };
    },

    speak_faster: () => {
      const nextRate = ctx.adjustSpeechRate(0.15);
      return {
        handled: true,
        headline: h.rate,
        spokenResponse: t.rateUpdated(nextRate),
      };
    },

    change_language: ({ language }) => {
      ctx.setLanguage(language);
      const confirmations = {
        en: 'Language changed to English.',
        hi: 'भाषा हिन्दी में बदल दी गई है।',
      };
      const hl = HEADLINES[language] || h;
      return {
        handled: true,
        headline: hl.language,
        spokenResponse: confirmations[language] || confirmations.en,
      };
    },

    help: () => ({
      handled: true,
      headline: h.help,
      spokenResponse: HELP_TEXT[ctx.language] || HELP_TEXT.en,
    }),

    new_conversation: () => {
      ctx.resetConversation();
      return {
        handled: true,
        headline: h.newChat,
        spokenResponse: t.newChat,
      };
    },

    cancel: () => {
      ctx.stopSpeaking();
      return {
        handled: true,
        openPanel: null,
        headline: h.main,
        spokenResponse: t.cancelled,
      };
    },

    sound_awareness_start: () => ({
      handled: true,
      openPanel: 'sound',
      headline: h.sound,
      spokenResponse: t.soundStart,
    }),

    sound_awareness_stop: () => ({
      handled: true,
      openPanel: null,
      headline: h.sound,
      spokenResponse: t.soundStop,
    }),

    memory_save: ({ note }) => {
      const saved = ctx.memory.saveMemory(note);
      return {
        handled: true,
        modeSwitch: 'personal_memory',
        openPanel: 'memory',
        headline: h.memory,
        spokenResponse: t.memorySaved(saved.text),
      };
    },

    memory_find: ({ query }) => {
      const matches = ctx.memory.findMemories(query);
      if (matches.length === 0) {
        return {
          handled: true,
          modeSwitch: 'personal_memory',
          openPanel: 'memory',
          headline: h.memory,
          spokenResponse: t.memoryMissing(query),
        };
      }
      const top = matches.slice(0, 3).map((m) => m.text).join('. ');
      return {
        handled: true,
        modeSwitch: 'personal_memory',
        openPanel: 'memory',
        headline: h.memory,
        spokenResponse: t.memoryFound(top),
      };
    },

    mode_seeing: () => ({
      handled: true,
      modeSwitch: 'seeing_assistant',
      openPanel: 'camera',
      headline: h.seeing,
      spokenResponse: t.seeing,
    }),

    mode_document: () => ({
      handled: true,
      modeSwitch: 'document_reader',
      openPanel: 'camera',
      headline: h.document,
      spokenResponse: t.document,
    }),

    mode_shopping: () => ({
      handled: true,
      modeSwitch: 'smart_shopping',
      openPanel: 'camera',
      headline: h.shopping,
      spokenResponse: t.shopping,
    }),

    mode_transport: () => ({
      handled: true,
      modeSwitch: 'public_transport',
      openPanel: 'camera',
      headline: h.transport,
      spokenResponse: t.transport,
    }),

    mode_forms: () => ({
      handled: true,
      modeSwitch: 'voice_forms',
      openPanel: 'forms',
      restartForm: true,
      headline: h.forms,
      spokenResponse: t.forms,
    }),

    mode_safety: ({ message }) => ({
      handled: true,
      modeSwitch: 'digital_safety',
      openPanel: 'safety',
      analyzeMessage: message || '',
      silent: Boolean(message),
      headline: h.safety,
      spokenResponse: message ? '' : t.safety,
    }),

    guided_demo: () => ({
      handled: true,
      openPanel: 'demo',
      headline: h.demo,
      spokenResponse: '',
      silent: true,
    }),
  };
}
