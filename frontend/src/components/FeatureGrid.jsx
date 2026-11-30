import { FeatureIcon, SpeakerIcon } from './Icons';
import { FEATURE_MODES, getModeMeta } from '../data/modes';

const FEATURE_DESCS = {
  en: {
    seeing_assistant: 'Describe your surroundings or ask questions about any photo you take.',
    document_reader: 'Read bills, letters, prescriptions and labels using local OCR.',
    public_transport: 'Read bus boards and route numbers from photos without guessing schedules.',
    smart_shopping: 'Identify product labels, prices and expiry dates from product images.',
    digital_safety: 'Detect scam indicators in suspicious messages, links and OTP traps.',
    voice_forms: 'Fill guided forms field by field using only your voice.',
    personal_memory: 'Save where you keep belongings and ask where they are anytime.',
    sound: 'Monitor ambient sound levels in your environment (experimental).',
  },
  hi: {
    seeing_assistant: 'अपने आसपास का विवरण करें या किसी फ़ोटो के बारे में प्रश्न पूछें।',
    document_reader: 'बिल, पत्र, नुस्खे और लेबल OCR से पढ़ें।',
    public_transport: 'बस बोर्ड और रूट नंबर फ़ोटो से पढ़ें, बिना शेड्यूल अनुमान के।',
    smart_shopping: 'उत्पाद लेबल, कीमत और एक्सपायरी डेट पहचानें।',
    digital_safety: 'संदिग्ध संदेशों, लिंक और OTP जाल में स्कैम पहचानें।',
    voice_forms: 'अपनी आवाज़ से एक-एक फील्ड भरकर गाइडेड फॉर्म पूरा करें।',
    personal_memory: 'सामान कहाँ रखा है याद रखें और जब चाहें पूछें।',
    sound: 'आसपास के ध्वनि स्तर की निगरानी करें (प्रायोगिक)।',
  },
  kn: {
    seeing_assistant: 'ನಿಮ್ಮ ಸುತ್ತಮುತ್ತಲಿನದನ್ನು ವಿವರಿಸಿ ಅಥವಾ ಯಾವುದೇ ಚಿತ್ರದ ಬಗ್ಗೆ ಪ್ರಶ್ನೆ ಕೇಳಿ.',
    document_reader: 'ಬಿಲ್, ಪತ್ರ, ಔಷಧಿ ಲೇಬಲ್‌ಗಳನ್ನು OCR ಮೂಲಕ ಓದಿ.',
    public_transport: 'ಬಸ್ ಬೋರ್ಡ್ ಮತ್ತು ಮಾರ್ಗ ಸಂಖ್ಯೆಗಳನ್ನು ಚಿತ್ರದಿಂದ ಓದಿ.',
    smart_shopping: 'ಉತ್ಪನ್ನ ಲೇಬಲ್, ಬೆಲೆ ಮತ್ತು ಅವಧಿ ದಿನಾಂಕ ಗುರುತಿಸಿ.',
    digital_safety: 'ಸಂಶಯಾಸ್ಪದ ಸಂದೇಶ, ಲಿಂಕ್ ಮತ್ತು OTP ಬಲೆಗಳಲ್ಲಿ ಸ್ಕ್ಯಾಮ್ ಪತ್ತೆ ಮಾಡಿ.',
    voice_forms: 'ನಿಮ್ಮ ಧ್ವನಿ ಮಾತ್ರ ಬಳಸಿ ಒಂದೊಂದೇ ಫೀಲ್ಡ್ ಭರ್ತಿ ಮಾಡಿ.',
    personal_memory: 'ವಸ್ತುಗಳನ್ನು ಎಲ್ಲಿಟ್ಟಿದ್ದೀರಿ ಎಂದು ಉಳಿಸಿ ಮತ್ತು ಯಾವಾಗ ಬೇಕಾದರೂ ಕೇಳಿ.',
    sound: 'ಪರಿಸರದ ಶಬ್ದ ಮಟ್ಟವನ್ನು ಮೇಲ್ವಿಚಾರಣೆ ಮಾಡಿ (ಪ್ರಾಯೋಗಿಕ).',
  },
};

const ACTION_LABELS = {
  en: 'Open',
  hi: 'खोलें',
  kn: 'ತೆರೆಯಿರಿ',
};

const SOUND_LABELS = {
  en: 'Sound Awareness',
  hi: 'ध्वनि जागरूकता',
  kn: 'ಧ್ವನಿ ಜಾಗೃತಿ',
};

export function FeatureGrid({ language, onModeSelect, onOpenSound }) {
  const descs = FEATURE_DESCS[language] || FEATURE_DESCS.en;
  const actionLabel = ACTION_LABELS[language] || ACTION_LABELS.en;
  const soundLabel = SOUND_LABELS[language] || SOUND_LABELS.en;

  const cards = FEATURE_MODES.map((mode) => {
    const localized = getModeMeta(mode.id, language);
    return {
      id: mode.id,
      icon: mode.icon,
      title: localized.title,
      desc: descs[mode.id] || localized.shortHint,
    };
  });

  return (
    <div className="features-grid" role="list">
      {cards.map((card) => (
        <button
          key={card.id}
          type="button"
          className="feature-card"
          role="listitem"
          onClick={() => onModeSelect(card.id)}
          aria-label={`${card.title}. ${card.desc}. ${actionLabel}.`}
        >
          <div className="feature-card-icon" aria-hidden="true">
            <FeatureIcon name={card.icon} />
          </div>
          <h3 className="feature-card-name">{card.title}</h3>
          <p className="feature-card-desc">{card.desc}</p>
          <span className="feature-card-action" aria-hidden="true">
            {actionLabel} <span className="feature-card-arrow">→</span>
          </span>
        </button>
      ))}

      {/* Sound Awareness card */}
      <button
        type="button"
        className="feature-card"
        role="listitem"
        onClick={onOpenSound}
        aria-label={`${soundLabel}. ${descs.sound}. ${actionLabel}.`}
      >
        <div className="feature-card-icon" aria-hidden="true">
          <SpeakerIcon />
        </div>
        <h3 className="feature-card-name">{soundLabel}</h3>
        <p className="feature-card-desc">{descs.sound}</p>
        <span className="feature-card-action" aria-hidden="true">
          {actionLabel} <span className="feature-card-arrow">→</span>
        </span>
      </button>
    </div>
  );
}
