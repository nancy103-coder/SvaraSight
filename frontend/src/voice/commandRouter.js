/**
 * Declarative intent-routing table for SVARASIGHT voice commands.
 * Matches local commands in English and Hindi without requiring an external AI API.
 */

export const GLOBAL_INTENTS = new Set([
  'stop_speaking',
  'interrupt',
  'repeat_last',
  'speak_slower',
  'speak_faster',
  'change_language',
  'help',
  'new_conversation',
  'cancel',
]);

const INTENT_RULES = [
  {
    intent: 'stop_speaking',
    patterns: [
      /^(stop|stop speaking|silence|quiet|be quiet|shut up|mute)$/i,
      /\b(stop speaking|silence please)\b/i,
      /(बोलना बंद करो|चुप रहो|रुको|आवाज़ बंद)/,
    ],
  },
  {
    intent: 'interrupt',
    patterns: [
      /\b(interrupt|stop and listen|listen to me)\b/i,
      /(मेरी बात सुनो|रुको और सुनो)/,
    ],
  },
  {
    intent: 'repeat_last',
    patterns: [
      /\b(repeat that|say again|say that again|repeat last|read that again|pardon|repeat|i didn't hear that|didn't hear that)\b/i,
      /(दोहराओ|फिर से बोलो|दोबारा बताओ|फिर से पढ़ो|सुनाई नहीं दिया)/,
    ],
  },
  {
    intent: 'speak_slower',
    patterns: [
      /\b(speak slower|slower|slow down|too fast)\b/i,
      /(धीरे बोलो|आहिस्ता बोलो)/,
    ],
  },
  {
    intent: 'speak_faster',
    patterns: [
      /\b(speak faster|faster|speed up|too slow)\b/i,
      /(तेज़ बोलो|जल्दी बोलो)/,
    ],
  },
  {
    intent: 'change_language',
    match: (text) => {
      const lower = text.toLowerCase();
      if (/\b(speak in english|speak english|english please)\b/i.test(lower)) {
        return { language: 'en' };
      }
      if (/\b(speak in hindi|speak hindi|hindi please)\b/i.test(lower) || /(हिंदी में बोलो|हिन्दी में बोलो)/.test(text)) {
        return { language: 'hi' };
      }
      if (/(english|अंग्रेज़ी)/i.test(lower) && /(change|switch|language|speak|भाषा|करो)/i.test(lower)) {
        return { language: 'en' };
      }
      if (/(hindi|हिन्दी|हिंदी)/i.test(lower) && /(change|switch|language|speak|भाषा|में|करो)/i.test(lower)) {
        return { language: 'hi' };
      }
      return null;
    },
  },
  {
    intent: 'help',
    patterns: [
      /\b(help|what can you do|commands|list commands)\b/i,
      /(मदद|क्या कर सकते हो)/,
    ],
  },
  {
    intent: 'new_conversation',
    patterns: [
      /\b(new conversation|start over|clear chat|reset conversation|new session)\b/i,
      /(नई बातचीत|फिर से शुरू)/,
    ],
  },
  {
    intent: 'cancel',
    patterns: [
      /^(cancel|go back|back|home|go home|exit|nevermind|never mind|close|back to assistant)$/i,
      /(रद्द करो|वापस जाओ|होम पर जाओ)/,
    ],
  },
  {
    intent: 'doc_pause',
    patterns: [
      /^(pause reading|pause)$/i,
      /(पढ़ना रोको)/,
    ],
  },
  {
    intent: 'doc_resume',
    patterns: [
      /\b(continue reading|resume reading|resume|keep reading)\b/i,
      /(जारी रखो|आगे पढ़ो)/,
    ],
  },
  {
    intent: 'doc_stop',
    patterns: [
      /\b(stop reading)\b/i,
      /(पढ़ना बंद करो)/,
    ],
  },
  {
    intent: 'doc_next',
    patterns: [
      /\b(next paragraph|skip paragraph)\b/i,
      /(अगला पैराग्राफ)/,
    ],
  },
  {
    intent: 'doc_prev',
    patterns: [
      /\b(previous paragraph|go back a little|back a little)\b/i,
      /(पिछला पैराग्राफ|थोड़ा पीछे जाओ)/,
    ],
  },
  {
    intent: 'doc_heading',
    patterns: [
      /\b(read the heading|what is the heading|read heading)\b/i,
      /(शीर्षक पढ़ो)/,
    ],
  },
  {
    intent: 'doc_find_date',
    patterns: [
      /\b(find the date|what is the date|what is the deadline|find deadline|deadline)\b/i,
      /(तारीख बताओ|अंतिम तारीख)/,
    ],
  },
  {
    intent: 'doc_find_amount',
    patterns: [
      /\b(find the amount|what is the amount|total amount|how much is it)\b/i,
      /(राशि बताओ|कुल राशि)/,
    ],
  },
  {
    intent: 'doc_summarize',
    patterns: [
      /\b(summarize this document|summarize|can you tell me the important parts|important parts|explain that simply|explain simply)\b/i,
      /(सारांश बताओ|ज़रूरी बातें बताओ|आसान भाषा में समझाओ)/,
    ],
  },
  {
    intent: 'doc_read_all',
    patterns: [
      /\b(read the whole document|read whole document|read all|read everything)\b/i,
      /(पूरा दस्तावेज़ पढ़ो)/,
    ],
  },
  {
    intent: 'capture_and_analyze',
    match: (text) => {
      const patterns = [
        /\b(capture and analy[sz]e|capture photo|capture a photo|take photo|take a photo|take picture|take a picture|take a picture and describe it|click a photo|capture now|snap now|analy[sz]e this image|analy[sz]e image|describe what is in front of me|describe what's in front of me|what is in front of me|what's in front of me|what can you see|tell me what is around me|tell me what's around me|what is around me|what's around me|describe what's around me|describe what is around me|look at this|help me see this|identify what i am looking at|what is this object|what is this|read this document|read this notice|read this page|read this label|read this bill|read this to me|read this|what is written here|what's written here|is there anything in my way|is there something in my way)\b/i,
        /(मेरे सामने क्या है|मेरे आसपास क्या है|देखकर बताओ|फोटो खींचकर बताओ|फ़ोटो खींचकर बताओ|मेरे सामने क्या दिखाई दे रहा है|फ़ोटो लो|फोटो लो|फ़ोटो खींचो|फोटो खींचो|तस्वीर लो|अभी कैप्चर करो|अभी फ़ोटो लो|इस छवि का विश्लेषण करो|फ़ोटो का विश्लेषण करो|यह क्या है|यह क्या चीज़ है|दस्तावेज़ पढ़ो|यह पढ़ो|यहाँ क्या लिखा है|क्या रास्ते में कुछ है)/,
      ];
      for (const pattern of patterns) {
        if (pattern.test(text)) {
          const isDoc = /\b(read this document|read this notice|read this page|read this label|read this bill|read this to me|read this|what is written here|what's written here)\b|(दस्तावेज़ पढ़ो|यह पढ़ो|यहाँ क्या लिखा है)/i.test(text);
          return {
            question: text.trim(),
            mode: isDoc ? 'document_reader' : 'seeing_assistant',
          };
        }
      }
      if (/^(?:find my .+|where (?:is|are) (?:my|the) .+|can you see my .+|what is next to my .+|which side of .+ is it on|मेरा .+ कहाँ है|मेरी .+ कहाँ है|मेरा .+ ढूंढो)/i.test(text)) {
        return {
          question: text.trim(),
          mode: 'seeing_assistant',
          allowExistingImage: true,
        };
      }
      return null;
    },
  },
  {
    intent: 'mode_seeing',
    patterns: [
      /\b(seeing assistant|open seeing assistant|open camera|start camera)\b/i,
      /(कैमरा खोलो|सीइंग असिस्टेंट)/,
    ],
  },
  {
    intent: 'mode_document',
    patterns: [
      /\b(open document reader|document reader|upload document)\b/i,
      /(डॉक्यूमेंट रीडर|दस्तावेज़ रीडर)/,
    ],
  },
  {
    intent: 'mode_safety',
    match: (text) => {
      const english = text.match(
        /^(?:please\s+)?(?:open\s+)?(?:check (?:if |whether )?this message(?: is a scam| for a scam)?|check scam|scam\s*shield|digital safety|is this a scam)[:\s,-]*(.*)$/i
      );
      if (english) return { message: (english[1] || '').trim() };
      if (/(स्कैम जांचो|धोखाधड़ी जांचो|स्कैम शील्ड)/.test(text)) return { message: '' };
      if (/\b(check this message|is this a scam|scam\s*shield)\b/i.test(text)) return { message: '' };
      return null;
    },
  },
];

export function matchVoiceIntent(rawText) {
  const text = (rawText || '').trim();
  if (!text) return null;

  for (const rule of INTENT_RULES) {
    if (rule.match) {
      const params = rule.match(text);
      if (params) {
        return { intent: rule.intent, params, rawText: text };
      }
    } else if (rule.patterns) {
      for (const pattern of rule.patterns) {
        if (pattern.test(text)) {
          return { intent: rule.intent, params: {}, rawText: text };
        }
      }
    }
  }

  return null;
}
