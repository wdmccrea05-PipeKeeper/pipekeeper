import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SUPPORTED_LANGS, translations, translate } from '@/components/i18n/index.jsx';
import { quickAccessTranslations } from '@/components/i18n/locales/quickAccess.jsx';

describe('Quick Access localization', () => {
  const source = readFileSync('src/components/navigation/FeatureQuickAccess.jsx', 'utf8');
  const keys = [...new Set([...source.matchAll(/\bt\(["']([\w.]+)["']/g)].map(match => match[1]))];
  it('uses translation keys without inline English fallback literals', () => {
    expect(source).not.toMatch(/\bt\(["'][\w.]+["']\s*,\s*["']/);
    expect(keys).toContain('quickAccess.manageSubscription');
    expect(source).toMatch(/description:\s*t\("quickAccess.manageSubscription"\),\s*page:\s*"Subscription"/);
  });

  it.each(SUPPORTED_LANGS.map(({ code }) => code))('has direct translations for every menu label in %s', lang => {
    for (const key of keys) {
      const direct = key.split('.').reduce((obj, part) => obj?.[part], translations[lang]);
      expect(typeof direct, lang + ':' + key).toBe('string');
      expect(direct.trim(), lang + ':' + key).not.toBe('');
      expect(direct, lang + ':' + key).not.toBe(key);
      expect(translate(key, {}, lang)).toBe(direct);
    }
    for (const key of keys.filter(key => key.startsWith('quickAccess.'))) {
      expect(translate(key, {}, lang)).toBe(quickAccessTranslations[lang].quickAccess[key.split('.')[1]]);
      if (lang !== 'en') expect(translate(key, {}, lang), lang + ':' + key).not.toBe(translate(key, {}, 'en'));
    }
  });
});
