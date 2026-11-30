export const DEMO_SCENARIOS = [
  {
    id: 'document',
    title: {
      en: '1. Document Reading',
      hi: '1. दस्तावेज़ पढ़ना',
      kn: '1. ದಾಖಲೆ ಓದುವಿಕೆ',
    },
    steps: [
      {
        title: {
          en: 'Sample Pharmacy Bill (OCR)',
          hi: 'नमूना फ़ार्मेसी बिल (OCR)',
          kn: 'ಮಾದರಿ ಔಷಧಿ ಬಿಲ್ (OCR)',
        },
        spoken: {
          en: 'Demonstration sample only. In this sample bill, the date is 12 March 2026 and the total amount is 480 rupees. In a real scan, SVARASIGHT reads only what Tesseract OCR detects and states clearly if a date or total is missing.',
          hi: 'यह केवल प्रदर्शन नमूना है। इस नमूना बिल में तारीख 12 मार्च 2026 और कुल राशि 480 रुपये है। वास्तविक स्कैन में SVARASIGHT केवल OCR द्वारा पढ़ा गया टेक्स्ट बताता है।',
          kn: 'ಇದು ಕೇವಲ ಪ್ರದರ್ಶನ ಮಾದರಿ. ಈ ಮಾದರಿ ಬಿಲ್‌ನಲ್ಲಿ ದಿನಾಂಕ 12 ಮಾರ್ಚ್ 2026 ಮತ್ತು ಒಟ್ಟು ಮೊತ್ತ 480 ರೂಪಾಯಿ. ನಿಜವಾದ ಸ್ಕ್ಯಾನ್‌ನಲ್ಲಿ OCR ಓದಿದ್ದನ್ನು ಮಾತ್ರ ಹೇಳಲಾಗುತ್ತದೆ.',
        },
        details: ['Sample date: 12 March 2026', 'Sample total: ₹480'],
      },
      {
        title: {
          en: 'Follow-up Question',
          hi: 'अगला प्रश्न',
          kn: 'ಮುಂದಿನ ಪ್ರಶ್ನೆ',
        },
        spoken: {
          en: 'Demonstration sample only. If you ask, "What is the total?", SVARASIGHT answers 480 rupees from the extracted text, without guessing missing fields.',
          hi: 'प्रदर्शन नमूना: यदि आप पूछते हैं "कुल राशि क्या है?", तो उत्तर निकाले गए टेक्स्ट से 480 रुपये होगा।',
          kn: 'ಪ್ರದರ್ಶನ ಮಾದರಿ: "ಒಟ್ಟು ಮೊತ್ತ ಎಷ್ಟು?" ಎಂದು ಕೇಳಿದರೆ ತೆಗೆದ ಪಠ್ಯದಿಂದ 480 ರೂಪಾಯಿ ಎಂದು ಉತ್ತರಿಸುತ್ತದೆ.',
        },
        details: ['Grounded follow-up from extracted OCR fields'],
      },
    ],
  },
  {
    id: 'image',
    title: {
      en: '2. Scene Understanding',
      hi: '2. दृश्य समझना',
      kn: '2. ದೃಶ್ಯ ವಿವರಣೆ',
    },
    steps: [
      {
        title: {
          en: 'Sample Kitchen Counter',
          hi: 'नमूना रसोई काउंटर',
          kn: 'ಮಾದರಿ ಅಡುಗೆಮನೆ ಕೌಂಟರ್',
        },
        spoken: {
          en: 'Demonstration sample only, not a live camera scan. With an AI vision key configured, the scene description would say: a kitchen counter with a white mug on the left and a closed notebook on the right. Without an AI key, SVARASIGHT honestly reports only OCR text.',
          hi: 'यह केवल प्रदर्शन नमूना है। AI विज़न कुंजी होने पर यह दृश्य बताता है: बाईं ओर एक सफ़ेद मग और दाईं ओर एक बंद नोटबुक। कुंजी के बिना यह केवल OCR टेक्स्ट पढ़ता है।',
          kn: 'ಇದು ಕೇವಲ ಪ್ರದರ್ಶನ ಮಾದರಿ. AI ವಿಷನ್ ಕೀ ಇದ್ದರೆ ಎಡಭಾಗದಲ್ಲಿ ಬಿಳಿ ಮಗ್ ಮತ್ತು ಬಲಭಾಗದಲ್ಲಿ ನೋಟ್‌ಬುಕ್ ಇದೆ ಎಂದು ವಿವರಿಸುತ್ತದೆ.',
        },
        details: ['Sample objects: white mug (left), closed notebook (right)'],
      },
    ],
  },
  {
    id: 'safety',
    title: {
      en: '3. Scam Shield',
      hi: '3. स्कैम शील्ड',
      kn: '3. ಸ್ಕ್ಯಾಮ್ ಶೀಲ್ಡ್',
    },
    steps: [
      {
        title: {
          en: 'Sample Phishing SMS',
          hi: 'नमूना फ़िशिंग SMS',
          kn: 'ಮಾದರಿ ವಂಚನೆ SMS',
        },
        spoken: {
          en: 'Demonstration sample only. Sample SMS: "URGENT: Your bank account is suspended. Share OTP at bit.ly/fake-kyc." Scam Shield flags urgency, an OTP request, impersonation clues, and a shortened link — while clearly stating this is pattern matching, not a security guarantee.',
          hi: 'प्रदर्शन नमूना: "तुरंत: आपका बैंक खाता बंद हो रहा है, OTP साझा करें।" स्कैम शील्ड जल्दबाज़ी, OTP माँग और संदिग्ध लिंक को चिह्नित करता है।',
          kn: 'ಪ್ರದರ್ಶನ ಮಾದರಿ: "ತುರ್ತು: ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಖಾತೆ ಸ್ಥಗಿತಗೊಂಡಿದೆ, OTP ಹಂಚಿಕೊಳ್ಳಿ." ಸ್ಕ್ಯಾಮ್ ಶೀಲ್ಡ್ ತುರ್ತು ಮತ್ತು OTP ವಿನಂತಿಯನ್ನು ಎಚ್ಚರಿಸುತ್ತದೆ.',
        },
        details: ['Flags: urgency, OTP request, shortened URL, impersonation'],
      },
    ],
  },
  {
    id: 'form',
    title: {
      en: '4. Voice Form',
      hi: '4. वॉइस फॉर्म',
      kn: '4. ಧ್ವನಿ ಫಾರ್ಮ್',
    },
    steps: [
      {
        title: {
          en: 'Hands-Free Guided Form',
          hi: 'हैंड्स-फ़्री निर्देशित फॉर्म',
          kn: 'ಹ್ಯಾಂಡ್ಸ್-ಫ್ರೀ ಮಾರ್ಗದರ್ಶಿತ ಫಾರ್ಮ್',
        },
        spoken: {
          en: 'Demonstration sample only. SVARASIGHT asks one question at a time — name, city, assistance needed, contact — reads everything back, lets you say "change city to Bengaluru", and waits for "confirm". Nothing is sent to external websites.',
          hi: 'प्रदर्शन नमूना: SVARASIGHT एक समय में एक प्रश्न पूछता है, सभी उत्तर वापस पढ़ता है, और पुष्टि के बाद केवल इसी सत्र में रखता है।',
          kn: 'ಪ್ರದರ್ಶನ ಮಾದರಿ: SVARASIGHT ಒಂದೊಂದೇ ಪ್ರಶ್ನೆ ಕೇಳುತ್ತದೆ, ಉತ್ತರಗಳನ್ನು ಓದಿ ಹೇಳುತ್ತದೆ ಮತ್ತು ದೃಢೀಕರಣಕ್ಕೆ ಕಾಯುತ್ತದೆ.',
        },
        details: ['One question at a time', 'Voice correction & explicit confirmation'],
      },
    ],
  },
  {
    id: 'memory',
    title: {
      en: '5. Personal Memory',
      hi: '5. पर्सनल मेमोरी',
      kn: '5. ವೈಯಕ್ತಿಕ ಸ್ಮರಣೆ',
    },
    steps: [
      {
        title: {
          en: 'Explicit Save & Recall',
          hi: 'स्पष्ट सहेजना और पूछना',
          kn: 'ಸ್ಪಷ್ಟ ಉಳಿಸುವಿಕೆ ಮತ್ತು ಮರುಪಡೆಯುವಿಕೆ',
        },
        spoken: {
          en: 'Demonstration sample only. Say "I kept my umbrella near the shoe rack" to save it locally in your browser, and later ask "Where did I keep my umbrella?" Nothing is saved silently or uploaded.',
          hi: 'प्रदर्शन नमूना: "मैंने अपना छाता जूता रैक के पास रखा है" बोलें, और बाद में पूछें "मेरा छाता कहाँ है?"। कुछ भी चुपचाप सहेजा नहीं जाता।',
          kn: 'ಪ್ರದರ್ಶನ ಮಾದರಿ: "ನನ್ನ ಛತ್ರಿಯನ್ನು ಶೂ ರ‍್ಯಾಕ್ ಬಳಿ ಇಟ್ಟಿದ್ದೇನೆ" ಎಂದು ಹೇಳಿ, ನಂತರ "ನನ್ನ ಛತ್ರಿ ಎಲ್ಲಿಟ್ಟಿದ್ದೇನೆ?" ಎಂದು ಕೇಳಿ.',
        },
        details: ['Stored locally in browser only', 'User-controlled edit & delete'],
      },
    ],
  },
];
