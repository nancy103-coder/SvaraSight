/**
 * Answer document/label follow-ups strictly from text and fields returned by OCR.
 * Missing dates, expiry, or totals are explicitly reported as missing. Nothing is invented.
 */
export function answerFromDocument(
  question,
  { extractedText = '', fields = {}, language = 'en' } = {}
) {
  const q = (question || '').trim().toLowerCase();
  if (!extractedText.trim()) return null;

  const asksDate = /\b(date|dated|when|expiry|expiration|expires|best before)\b|(तारीख|तिथि|समाप्ति|एक्सपायरी|ದಿನಾಂಕ|ಅವಧಿ)/i.test(q);
  const asksTotal = /\b(total|amount|price|cost|due|balance|mrp|sum|how much)\b|(कुल|राशि|कीमत|दाम|ಒಟ್ಟು|ಬೆಲೆ|ಮೊತ್ತ)/i.test(q);
  const asksRead = /\b(read|repeat the text|what does it say|read it again|full text|summary)\b|(पूरा पढ़ो|क्या लिखा है|ಪೂರ್ತಿ ಓದು|ಏನು ಬರೆದಿದೆ)/i.test(q);

  if (asksDate && !asksTotal) {
    if (fields.dates?.length) {
      if (language === 'hi') {
        return `निकाले गए टेक्स्ट में ये तारीखें मिली हैं: ${fields.dates.join(', ')}। OCR अंकों को गलत पढ़ सकता है, कृपया पुष्टि करें।`;
      }
      if (language === 'kn') {
        return `ತೆಗೆದ ಪಠ್ಯದಲ್ಲಿ ಈ ದಿನಾಂಕಗಳು ಕಂಡುಬಂದಿವೆ: ${fields.dates.join(', ')}. OCR ಅಂಕಿಗಳನ್ನು ತಪ್ಪಾಗಿ ಓದಬಹುದು, ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ.`;
      }
      return `The extracted OCR text includes these dates: ${fields.dates.join(', ')}. OCR can misread digits, so please verify them.`;
    }
    if (language === 'hi') return 'निकाले गए टेक्स्ट में कोई तारीख नहीं मिली, इसलिए मैं अनुमान नहीं लगाऊँगा।';
    if (language === 'kn') return 'ತೆಗೆದ ಪಠ್ಯದಲ್ಲಿ ಯಾವುದೇ ದಿನಾಂಕ ಕಂಡುಬಂದಿಲ್ಲ, ಆದ್ದರಿಂದ ನಾನು ಊಹಿಸುವುದಿಲ್ಲ.';
    return 'I do not see a date in the extracted OCR text, so I will not guess one.';
  }

  if (asksTotal) {
    const lines = [...(fields.amounts || []), ...(fields.key_lines || [])];
    if (lines.length) {
      const unique = [...new Set(lines)].slice(0, 6);
      if (language === 'hi') {
        return `निकाले गए टेक्स्ट में ये राशियाँ या मुख्य पंक्तियाँ मिली हैं: ${unique.join('. ')}। यह केवल OCR है, सत्यापित बिल नहीं।`;
      }
      if (language === 'kn') {
        return `ತೆಗೆದ ಪಠ್ಯದಲ್ಲಿ ಈ ಮೊತ್ತಗಳು ಅಥವಾ ಮುಖ್ಯ ಸಾಲುಗಳು ಕಂಡುಬಂದಿವೆ: ${unique.join('. ')}. ಇದು OCR ಮಾತ್ರ, ಪರಿಶೀಲಿಸಿದ ಒಟ್ಟು ಮೊತ್ತವಲ್ಲ.`;
      }
      return `These amounts or key lines were extracted from OCR: ${unique.join('. ')}. Please verify against the original document.`;
    }
    if (language === 'hi') return 'निकाले गए टेक्स्ट में कोई कुल राशि या कीमत नहीं मिली, इसलिए मैं अनुमान नहीं लगाऊँगा।';
    if (language === 'kn') return 'ತೆಗೆದ ಪಠ್ಯದಲ್ಲಿ ಯಾವುದೇ ಒಟ್ಟು ಮೊತ್ತ ಅಥವಾ ಬೆಲೆ ಕಂಡುಬಂದಿಲ್ಲ, ಆದ್ದರಿಂದ ನಾನು ಊಹಿಸುವುದಿಲ್ಲ.';
    return 'I do not see a total or amount in the extracted OCR text, so I will not invent one.';
  }

  if (asksRead) {
    return extractedText.slice(0, 800);
  }

  return null;
}
