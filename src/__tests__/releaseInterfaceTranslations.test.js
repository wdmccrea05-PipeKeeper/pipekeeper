import { describe, expect, it } from 'vitest';
import { translate, translations } from '@/components/i18n/index.jsx';

describe('release interface labels', () => {
  const keys = ['nav.openMenu', 'nav.closeMenu', 'reporting.exported', 'insights.story', 'insights.viewStoryCard', 'pipes.search', 'pipes.gridView', 'pipes.listView'];
  it.each(Object.keys(translations))('provides actual localized labels for %s', (locale) => {
    for (const key of keys) {
      const value = key.split('.').reduce((node, part) => node?.[part], translations[locale]);
      expect(typeof value, key).toBe('string');
      expect(value.trim(), key).not.toBe('');
      expect(translate(key, {}, locale), key).toBe(value);
      expect(value, key).not.toBe(key);
      if (locale !== 'en') expect(value, key).not.toBe(translate(key, {}, 'en'));
    }
  });
});
