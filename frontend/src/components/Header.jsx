import { LANGUAGES } from '../data/modes';
import { BrandIcon } from './Icons';

const TEXT_SIZE_LABELS = {
  normal: 'A',
  large: 'A+',
  xlarge: 'A++',
};

export function Header({
  language,
  onLanguageChange,
  highContrast,
  onToggleHighContrast,
  textSize,
  onCycleTextSize,
  health,
  copy,
}) {
  const isOnline = health?.status === 'ok';
  const aiLabel = health?.ai_mode === 'configured' ? copy.aiModeBadge : copy.localModeBadge;

  return (
    <header className="top-bar">
      <div className="brand-group">
        <div className="brand-mark" aria-hidden="true">
          <BrandIcon />
        </div>
        <div>
          <span className="brand-title">SVARASIGHT</span>
          <p className="brand-subtitle">{copy.tagline}</p>
        </div>
      </div>

      <div className="header-controls">
        <div className="health-pill" role="status" aria-live="polite">
          <span
            className={`health-dot ${health === null ? '' : isOnline ? 'online' : 'offline'}`}
            aria-hidden="true"
          />
          <span>
            {isOnline
              ? `${copy.backendOnline} · ${aiLabel}${health?.ocr_available ? ` · ${copy.ocrReadyBadge}` : ''}`
              : copy.backendOffline}
          </span>
        </div>

        <div className="a11y-controls" role="group" aria-label="Accessibility display settings">
          <button
            type="button"
            className="a11y-btn"
            aria-pressed={highContrast}
            onClick={onToggleHighContrast}
          >
            {copy.highContrastLabel}
          </button>
          <button
            type="button"
            className="a11y-btn"
            aria-label={`${copy.textSizeLabel}: ${textSize}`}
            onClick={onCycleTextSize}
          >
            {copy.textSizeLabel}: {TEXT_SIZE_LABELS[textSize] || 'A'}
          </button>
        </div>

        <div className="language-switcher" role="group" aria-label="Language selector">
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              className="lang-btn"
              aria-pressed={language === lang.code}
              aria-label={`Switch language to ${lang.label} (${lang.nativeLabel})`}
              onClick={() => onLanguageChange(lang.code)}
            >
              {lang.nativeLabel}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
