import { useCallback, useState } from 'react';

const FIELDS = {
  en: [
    { key: 'fullName', label: 'Full name', prompt: 'What is your full name?' },
    { key: 'city', label: 'City', prompt: 'Which city or town do you live in?' },
    { key: 'assistance', label: 'Assistance needed', prompt: 'What kind of help do you need?' },
    {
      key: 'contact',
      label: 'Preferred contact',
      prompt: 'How should someone reach you, such as a phone number or email? This stays in this session and is not sent anywhere.',
    },
  ],
  hi: [
    { key: 'fullName', label: 'पूरा नाम', prompt: 'आपका पूरा नाम क्या है?' },
    { key: 'city', label: 'शहर', prompt: 'आप किस शहर या कस्बे में रहते हैं?' },
    { key: 'assistance', label: 'सहायता', prompt: 'आपको किस तरह की मदद चाहिए?' },
    {
      key: 'contact',
      label: 'संपर्क',
      prompt: 'आपसे कैसे संपर्क किया जाए, जैसे फ़ोन या ईमेल? यह केवल इस सत्र में रहेगा और कहीं नहीं भेजा जाएगा।',
    },
  ],
  kn: [
    { key: 'fullName', label: 'ಪೂರ್ಣ ಹೆಸರು', prompt: 'ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರು ಏನು?' },
    { key: 'city', label: 'ನಗರ', prompt: 'ನೀವು ಯಾವ ನಗರ ಅಥವಾ ಪಟ್ಟಣದಲ್ಲಿ ವಾಸಿಸುತ್ತೀರಿ?' },
    { key: 'assistance', label: 'ಸಹಾಯ', prompt: 'ನಿಮಗೆ ಯಾವ ರೀತಿಯ ಸಹಾಯ ಬೇಕು?' },
    {
      key: 'contact',
      label: 'ಸಂಪರ್ಕ',
      prompt: 'ನಿಮ್ಮನ್ನು ಹೇಗೆ ಸಂಪರ್ಕಿಸಬೇಕು, ಫೋನ್ ಅಥವಾ ಇಮೇಲ್? ಇದು ಈ ಸೆಷನ್‌ನಲ್ಲೇ ಉಳಿಯುತ್ತದೆ.',
    },
  ],
};

const EMPTY = { fullName: '', city: '', assistance: '', contact: '' };

function fieldList(language) {
  return FIELDS[language] || FIELDS.en;
}

function summary(fields, values) {
  return fields.map((field) => `${field.label}: ${values[field.key] || 'blank'}`).join('. ');
}

function isConfirm(text) {
  return /^(yes|yeah|confirm|confirmed|correct|that's right|thats right|finish|done|हाँ|हां|सही|पुष्टि|ಹೌದು|ಸರಿ|ದೃಢೀಕರಿಸು)$/i.test(
    text
  );
}

const FORM_SPEECH = {
  en: {
    didNotCatch: 'I did not catch an answer. Please say it again, or type it.',
    startingNew: (p) => `Starting a new sample form. ${p}`,
    alreadyDone: 'This sample form is already complete. Nothing was submitted. Say start over, or cancel to return.',
    confirmed: 'Confirmed. I kept these answers only in this browser session. Nothing was submitted to an external website.',
    updated: (label, val, sum) => `Updated ${label} to ${val}. ${sum}. Say confirm if this is right.`,
    restartFromStart: (p) => `Let's correct the answers from the start. ${p}`,
    reviewPrompt: (sum) => `Say confirm if these answers are right, or say change city to the new city. ${sum}`,
    savedNext: (label, val, nextP) => `Saved ${label}: ${val}. ${nextP}`,
    reviewSummary: (sum) => `Here is everything I heard. ${sum}. Say confirm to finish, or say change city to a new value.`,
    progressAsk: (s, total) => `Question ${s} of ${total}`,
    progressReview: 'Review',
    progressDone: 'Complete',
  },
  hi: {
    didNotCatch: 'मुझे उत्तर सुनाई नहीं दिया। कृपया फिर से बोलें या टाइप करें।',
    startingNew: (p) => `नया नमूना फॉर्म शुरू हो रहा है। ${p}`,
    alreadyDone: 'यह नमूना फॉर्म पहले ही पूरा हो चुका है। कुछ भी बाहर नहीं भेजा गया।',
    confirmed: 'पुष्टि हो गई। उत्तर केवल इस ब्राउज़र सत्र में रखे गए हैं।',
    updated: (label, val, sum) => `${label} को ${val} पर अपडेट किया गया। ${sum}। सही होने पर पुष्टि कहें।`,
    restartFromStart: (p) => `आइए शुरू से उत्तर सुधारें। ${p}`,
    reviewPrompt: (sum) => `यदि उत्तर सही हैं तो पुष्टि कहें। ${sum}`,
    savedNext: (label, val, nextP) => `${label} सहेजा गया: ${val}। ${nextP}`,
    reviewSummary: (sum) => `मैंने यह सब सुना: ${sum}। समाप्त करने के लिए पुष्टि कहें।`,
    progressAsk: (s, total) => `प्रश्न ${s} / ${total}`,
    progressReview: 'समीक्षा',
    progressDone: 'पूर्ण',
  },
  kn: {
    didNotCatch: 'ಉತ್ತರ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
    startingNew: (p) => `ಹೊಸ ಮಾದರಿ ಫಾರ್ಮ್ ಪ್ರಾರಂಭಿಸಲಾಗುತ್ತಿದೆ. ${p}`,
    alreadyDone: 'ಈ ಮಾದರಿ ಫಾರ್ಮ್ ಈಗಾಗಲೇ ಪೂರ್ಣಗೊಂಡಿದೆ. ಯಾವುದೂ ಹೊರಗೆ ಕಳುಹಿಸಲಾಗಿಲ್ಲ.',
    confirmed: 'ದೃಢೀಕರಿಸಲಾಗಿದೆ. ಈ ಉತ್ತರಗಳನ್ನು ಈ ಬ್ರೌಸರ್ ಸೆಷನ್‌ನಲ್ಲಿ ಮಾತ್ರ ಉಳಿಸಲಾಗಿದೆ.',
    updated: (label, val, sum) => `${label} ಅನ್ನು ${val} ಗೆ ನವೀಕರಿಸಲಾಗಿದೆ. ${sum}. ಸರಿಯಿದ್ದರೆ ದೃಢೀಕರಿಸು ಎಂದು ಹೇಳಿ.`,
    restartFromStart: (p) => `ಮೊದಲಿನಿಂದ ಉತ್ತರಗಳನ್ನು ಸರಿಪಡಿಸೋಣ. ${p}`,
    reviewPrompt: (sum) => `ಈ ಉತ್ತರಗಳು ಸರಿಯಿದ್ದರೆ ದೃಢೀಕರಿಸು ಎಂದು ಹೇಳಿ. ${sum}`,
    savedNext: (label, val, nextP) => `${label} ಉಳಿಸಲಾಗಿದೆ: ${val}. ${nextP}`,
    reviewSummary: (sum) => `ನಾನು ಕೇಳಿದ ವಿವರಗಳು: ${sum}. ಮುಗಿಸಲು ದೃಢೀಕರಿಸು ಎಂದು ಹೇಳಿ.`,
    progressAsk: (s, total) => `ಪ್ರಶ್ನೆ ${s} / ${total}`,
    progressReview: 'ಪರಿಶೀಲನೆ',
    progressDone: 'ಪೂರ್ಣಗೊಂಡಿದೆ',
  },
};

export function useGuidedForm(language = 'en') {
  const fields = fieldList(language);
  const t = FORM_SPEECH[language] || FORM_SPEECH.en;
  const [step, setStep] = useState(0);
  const [values, setValues] = useState(EMPTY);
  const [phase, setPhase] = useState('asking');
  const [draft, setDraft] = useState('');

  const begin = useCallback(() => {
    setStep(0);
    setValues(EMPTY);
    setPhase('asking');
    setDraft('');
  }, []);

  const applyAnswer = useCallback(
    (raw) => {
      const cleaned = (raw || '').trim();
      if (!cleaned) {
        return { spoken: t.didNotCatch };
      }

      if (phase === 'done') {
        if (/^(start over|reset|new form|फिर से|ಹೊಸ ಫಾರ್ಮ್)$/i.test(cleaned)) {
          begin();
          return { spoken: t.startingNew(fields[0].prompt) };
        }
        return {
          spoken: t.alreadyDone,
        };
      }

      if (phase === 'review') {
        if (isConfirm(cleaned)) {
          setPhase('done');
          return {
            spoken: t.confirmed,
          };
        }
        const edit = cleaned.match(/^(?:change|correct|edit|update)\s+(?:my\s+)?(.+?)\s+(?:to|as)\s+(.+)$/i);
        if (edit) {
          const label = edit[1].toLowerCase();
          const field = fields.find(
            (item) =>
              label.includes(item.key.toLowerCase()) ||
              item.label.toLowerCase().includes(label) ||
              label.includes(item.label.toLowerCase())
          );
          if (field) {
            const next = { ...values, [field.key]: edit[2].trim() };
            setValues(next);
            return {
              spoken: t.updated(field.label, edit[2].trim(), summary(fields, next)),
            };
          }
        }
        if (/^(no|edit|change|correct)$/i.test(cleaned)) {
          setPhase('asking');
          setStep(0);
          setDraft(values[fields[0].key] || '');
          return { spoken: t.restartFromStart(fields[0].prompt) };
        }
        return {
          spoken: t.reviewPrompt(summary(fields, values)),
        };
      }

      const field = fields[step];
      const next = { ...values, [field.key]: cleaned };
      setValues(next);
      setDraft('');
      if (step + 1 < fields.length) {
        const nextStep = step + 1;
        setStep(nextStep);
        return { spoken: t.savedNext(field.label, cleaned, fields[nextStep].prompt) };
      }
      setPhase('review');
      return {
        spoken: t.reviewSummary(summary(fields, next)),
      };
    },
    [begin, fields, phase, step, t, values]
  );

  const editField = useCallback(
    (index) => {
      setPhase('asking');
      setStep(index);
      setDraft(values[fields[index].key] || '');
    },
    [fields, values]
  );

  return {
    step,
    values,
    phase,
    draft,
    setDraft,
    fields,
    begin,
    applyAnswer,
    editField,
    progressLabel:
      phase === 'asking' ? t.progressAsk(step + 1, fields.length) : phase === 'review' ? t.progressReview : t.progressDone,
    progressValue: phase === 'asking' ? step + 1 : fields.length,
  };
}
