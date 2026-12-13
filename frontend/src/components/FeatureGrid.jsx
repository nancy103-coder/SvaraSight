import { FeatureIcon } from './Icons';
import { FEATURE_MODES, getModeMeta } from '../data/modes';

const FEATURE_DESCS = {
  en: {
    seeing_assistant: 'Describe your surroundings or ask questions about any photo you take.',
    digital_safety: 'Detect scam indicators in suspicious messages, links and OTP traps.',
    document_reader: 'Read bills, letters, prescriptions and labels using local OCR.',
    voice_forms: 'Fill guided forms field by field using only your voice.',
    smart_shopping: 'Identify product labels, prices and expiry dates from product images.',
    public_transport: 'Read bus boards and route numbers from photos without guessing schedules.',
  },
  hi: {
    seeing_assistant: 'अपने आसपास का विवरण करें या किसी फ़ोटो के बारे में प्रश्न पूछें।',
    digital_safety: 'संदिग्ध संदेशों, लिंक और OTP जाल में स्कैम पहचानें।',
    document_reader: 'बिल, पत्र, नुस्खे और लेबल OCR से पढ़ें।',
    voice_forms: 'अपनी आवाज़ से एक-एक फील्ड भरकर गाइडेड फॉर्म पूरा करें।',
    smart_shopping: 'उत्पाद लेबल, कीमत और एक्सपायरी डेट पहचानें।',
    public_transport: 'बस बोर्ड और रूट नंबर फ़ोटो से पढ़ें, बिना शेड्यूल अनुमान के।',
  },
};

const ACTION_LABELS = {
  en: 'Open',
  hi: 'खोलें',
};

export function FeatureGrid({ language, onModeSelect }) {
  const descs = FEATURE_DESCS[language] || FEATURE_DESCS.en;
  const actionLabel = ACTION_LABELS[language] || ACTION_LABELS.en;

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
    </div>
  );
}
