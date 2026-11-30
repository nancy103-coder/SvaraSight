/**
 * Declarative intent-routing table for SVARASIGHT voice commands.
 * Matches local commands in English, Hindi, and Kannada without requiring an external AI API.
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
      /(ಮಾತು ನಿಲ್ಲಿಸು|ನಿಲ್ಲಿಸು|ಮೌನ)/,
    ],
  },
  {
    intent: 'interrupt',
    patterns: [
      /\b(interrupt|stop and listen|listen to me)\b/i,
      /(मेरी बात सुनो|रुको और सुनो)/,
      /(ನನ್ನ ಮಾತು ಕೇಳು)/,
    ],
  },
  {
    intent: 'repeat_last',
    patterns: [
      /\b(repeat that|say again|repeat last|read that again|pardon|repeat)\b/i,
      /(दोहराओ|फिर से बोलो|दोबारा बताओ)/,
      /(ಮತ್ತೆ ಹೇಳು|ಪುನರಾವರ್ತಿಸು)/,
    ],
  },
  {
    intent: 'speak_slower',
    patterns: [
      /\b(speak slower|slower|slow down|too fast)\b/i,
      /(धीरे बोलो|आहिस्ता बोलो)/,
      /(ನಿಧಾನವಾಗಿ ಮಾತನಾಡಿ|ನಿಧಾನ)/,
    ],
  },
  {
    intent: 'speak_faster',
    patterns: [
      /\b(speak faster|faster|speed up|too slow)\b/i,
      /(तेज़ बोलो|जल्दी बोलो)/,
      /(ವೇಗವಾಗಿ ಮಾತನಾಡಿ)/,
    ],
  },
  {
    intent: 'change_language',
    match: (text) => {
      const lower = text.toLowerCase();
      if (/(english|अंग्रेज़ी|ಇಂಗ್ಲಿಷ್)/i.test(lower) && /(change|switch|language|speak|भाषा|ಭಾಷೆ|करो|ಮಾಡು)/i.test(lower)) {
        return { language: 'en' };
      }
      if (/(hindi|हिन्दी|हिंदी|ಹಿಂದಿ)/i.test(lower) && /(change|switch|language|speak|भाषा|ಭಾಷೆ|में|करो|ಮಾಡು)/i.test(lower)) {
        return { language: 'hi' };
      }
      if (/(kannada|कन्नड़|ಕನ್ನಡ)/i.test(lower) && /(change|switch|language|speak|भाषा|ಭಾಷೆ|ನಲ್ಲಿ|करो|ಮಾಡು)/i.test(lower)) {
        return { language: 'kn' };
      }
      return null;
    },
  },
  {
    intent: 'help',
    patterns: [
      /\b(help|what can you do|commands|list commands)\b/i,
      /(मदद|क्या कर सकते हो)/,
      /(ಸಹಾಯ|ಏನು ಮಾಡಬಹುದು)/,
    ],
  },
  {
    intent: 'new_conversation',
    patterns: [
      /\b(new conversation|start over|clear chat|reset conversation|new session)\b/i,
      /(नई बातचीत|फिर से शुरू)/,
      /(ಹೊಸ ಸಂಭಾಷಣೆ)/,
    ],
  },
  {
    intent: 'cancel',
    patterns: [
      /^(cancel|go back|exit|nevermind|never mind|close|back to assistant)$/i,
      /(रद्द करो|वापस जाओ)/,
      /(ರದ್ದುಮಾಡು|ಹಿಂದೆ ಹೋಗು)/,
    ],
  },
  {
    intent: 'sound_awareness_start',
    patterns: [
      /\b(start sound awareness|sound awareness|listen for sounds)\b/i,
      /(साउंड अवेयरनेस|आवाज़ सुनो)/,
      /(ಧ್ವನಿ ಜಾಗೃತಿ)/,
    ],
  },
  {
    intent: 'sound_awareness_stop',
    patterns: [
      /\b(stop sound awareness|stop listening for sounds)\b/i,
    ],
  },
  {
    intent: 'memory_save',
    match: (text) => {
      const patterns = [
        /(?:remember(?: that)?|save(?: that)?)\s+(?:i\s+(?:kept|put|left)\s+)?(.+)/i,
        /^i\s+(?:kept|put|left)\s+(.+)/i,
        /^याद रखो\s+(.+)/,
        /^मैंने\s+(.+?)\s+रखा/,
        /^ನೆನಪಿಡು\s+(.+)/,
      ];
      for (const re of patterns) {
        const m = text.match(re);
        if (m && m[1]) {
          return { note: m[1].trim() };
        }
      }
      return null;
    },
  },
  {
    intent: 'memory_find',
    match: (text) => {
      const patterns = [
        /(?:where did i (?:keep|put|leave)|find(?: where i (?:kept|put))?|what did i say about)\s+(.+?)\??$/i,
        /(?:मेरा|मेरी|मेरे)\s+(.+?)\s+कहाँ/,
        /(?:ನನ್ನ)\s+(.+?)\s+ಎಲ್ಲಿ/,
      ];
      for (const re of patterns) {
        const m = text.match(re);
        if (m && m[1]) {
          return { query: m[1].replace(/\b(my|the|is|are)\b/gi, '').trim() };
        }
      }
      return null;
    },
  },
  {
    intent: 'mode_seeing',
    patterns: [
      /\b(describe what is in front|describe what's in front|what is in front of me|what's in front of me|seeing assistant|describe surroundings|understand this image|what is in this (?:picture|photo|image))\b/i,
      /(मेरे सामने क्या है|आसपास बताओ)/,
      /(ನನ್ನ ಮುಂದೆ ಏನಿದೆ|ಸುತ್ತಮುತ್ತಲಿನ ವಿವರಣೆ)/,
    ],
  },
  {
    intent: 'mode_document',
    patterns: [
      /\b(read this document|read this label|read this bill|document reader|read medicine|scan document)\b/i,
      /(दस्तावेज़ पढ़ो|बिल पढ़ो|लेबल पढ़ो)/,
      /(ದಾಖಲೆ ಓದು|ಬಿಲ್ ಓದು)/,
    ],
  },
  {
    intent: 'mode_shopping',
    patterns: [
      /\b(identify this product|identify this currency|smart shopping|check currency|read price|read receipt|expiry date)\b/i,
      /(उत्पाद पहचानो|नोट पहचानो|मुद्रा पहचानो|कीमत बताओ)/,
      /(ಉತ್ಪನ್ನ ಗುರುತಿಸು|ಕರೆನ್ಸಿ ಗುರುತಿಸು|ಬೆಲೆ ಹೇಳು)/,
    ],
  },
  {
    intent: 'mode_transport',
    patterns: [
      /\b(read this bus destination|bus destination|bus number|public transport|read signboard)\b/i,
      /(बस नंबर|बस कहाँ जा रही)/,
      /(ಬಸ್ ಸಂಖ್ಯೆ|ಬಸ್ ಎಲ್ಲಿಗೆ)/,
    ],
  },
  {
    intent: 'mode_forms',
    patterns: [
      /\b(help me fill (?:out )?(?:this|a) form|fill out a form|voice forms|start form)\b/i,
      /(फॉर्म भरो|फॉर्म भरने में मदद)/,
      /(ಫಾರ್ಮ್ ಭರ್ತಿ ಮಾಡು)/,
    ],
  },
  {
    intent: 'mode_safety',
    match: (text) => {
      const english = text.match(
        /^(?:please\s+)?(?:check (?:if )?this message(?: is a scam| for a scam)?|check scam|digital safety|is this a scam)[:\s,-]*(.*)$/i
      );
      if (english) return { message: (english[1] || '').trim() };
      if (/(स्कैम जांचो|धोखाधड़ी जांचो|ಸ್ಕ್ಯಾಮ್ ಪರಿಶೀಲಿಸು)/.test(text)) return { message: '' };
      if (/\b(check this message|is this a scam|scam shield)\b/i.test(text)) return { message: '' };
      return null;
    },
  },
  {
    intent: 'guided_demo',
    patterns: [
      /\b(guided demo|start demo|show demo|hackathon demo|demonstration)\b/i,
      /(डेमो शुरू|प्रदर्शन)/,
      /(ಡೆಮೊ ಪ್ರಾರಂಭ)/,
    ],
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
