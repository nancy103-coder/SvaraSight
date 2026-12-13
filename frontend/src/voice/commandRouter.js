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
      /\b(repeat that|say again|repeat last|read that again|pardon|repeat)\b/i,
      /(दोहराओ|फिर से बोलो|दोबारा बताओ)/,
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
      /^(cancel|go back|exit|nevermind|never mind|close|back to assistant)$/i,
      /(रद्द करो|वापस जाओ)/,
    ],
  },
  {
    intent: 'sound_awareness_start',
    patterns: [
      /\b(start sound awareness|sound awareness|listen for sounds)\b/i,
      /(साउंड अवेयरनेस|आवाज़ सुनो)/,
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
    intent: 'capture_and_analyze',
    patterns: [
      /\b(capture and analy[sz]e|capture photo|capture a photo|take photo|take a photo|take picture|take a picture|take a picture and describe it|click a photo|capture now|snap now|analy[sz]e this image|analy[sz]e image|describe what is in front of me|describe what's in front of me|what is in front of me|what's in front of me|what can you see|tell me what is around me|tell me what's around me|look at this|help me see this|identify what i am looking at)\b/i,
      /(मेरे सामने क्या है|मेरे आसपास क्या है|देखकर बताओ|फोटो खींचकर बताओ|फ़ोटो खींचकर बताओ|मेरे सामने क्या दिखाई दे रहा है|फ़ोटो लो|फोटो लो|फ़ोटो खींचो|फोटो खींचो|तस्वीर लो|अभी कैप्चर करो|अभी फ़ोटो लो|इस छवि का विश्लेषण करो|फ़ोटो का विश्लेषण करो)/,
    ],
  },
  {
    intent: 'mode_seeing',
    patterns: [
      /\b(describe what is in front|describe what's in front|seeing assistant|describe surroundings|understand this image|what is in this (?:picture|photo|image))\b/i,
      /(आसपास बताओ)/,
    ],
  },
  {
    intent: 'mode_document',
    patterns: [
      /\b(read this document|read this label|read this bill|document reader|read medicine|scan document)\b/i,
      /(दस्तावेज़ पढ़ो|बिल पढ़ो|लेबल पढ़ो)/,
    ],
  },
  {
    intent: 'mode_shopping',
    patterns: [
      /\b(identify this product|identify this currency|smart shopping|check currency|read price|read receipt|expiry date)\b/i,
      /(उत्पाद पहचानो|नोट पहचानो|मुद्रा पहचानो|कीमत बताओ)/,
    ],
  },
  {
    intent: 'mode_transport',
    patterns: [
      /\b(read this bus destination|bus destination|bus number|public transport|read signboard)\b/i,
      /(बस नंबर|बस कहाँ जा रही)/,
    ],
  },
  {
    intent: 'mode_forms',
    patterns: [
      /\b(help me fill (?:out )?(?:this|a) form|fill out a form|voice forms|start form)\b/i,
      /(फॉर्म भरो|फॉर्म भरने में मदद)/,
    ],
  },
  {
    intent: 'mode_safety',
    match: (text) => {
      const english = text.match(
        /^(?:please\s+)?(?:check (?:if )?this message(?: is a scam| for a scam)?|check scam|digital safety|is this a scam)[:\s,-]*(.*)$/i
      );
      if (english) return { message: (english[1] || '').trim() };
      if (/(स्कैम जांचो|धोखाधड़ी जांचो)/.test(text)) return { message: '' };
      if (/\b(check this message|is this a scam|scam shield)\b/i.test(text)) return { message: '' };
      return null;
    },
  },
  {
    intent: 'guided_demo',
    patterns: [
      /\b(guided demo|start demo|show demo|hackathon demo|demonstration)\b/i,
      /(डेमो शुरू|प्रदर्शन)/,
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
