import { Languages } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function LanguageSelector({ dark = false }) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <label
      className="language-selector"
      style={dark ? {
        color: '#ffffff',
        borderColor: 'rgba(255,255,255,0.3)',
        backgroundColor: 'rgba(255,255,255,0.12)',
      } : undefined}
    >
      <Languages size={16} aria-hidden="true" />
      <span className="language-selector-label">{t('Language')}</span>
      <select
        aria-label={t('Language')}
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
      >
        <option value="en">English</option>
        <option value="hi">हिन्दी</option>
      </select>
    </label>
  );
}
