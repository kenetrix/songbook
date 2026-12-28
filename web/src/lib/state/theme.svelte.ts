export const themes = ['system', 'light', 'dark'] as const;
export type Theme = (typeof themes)[number];

const STORAGE_KEY = 'theme';
/** Color of the browser bar, matches --paper in app.css. */
const barColors = { light: '#f3f0e8', dark: '#20302a' };

function storedTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  return themes.find((theme) => theme === stored) ?? 'system';
}

/** Light or dark appearance. Stored per device, because it depends on the room. */
class ThemeSetting {
  current = $state<Theme>(storedTheme());

  constructor() {
    this.#apply();
  }

  set(theme: Theme) {
    this.current = theme;
    localStorage.setItem(STORAGE_KEY, theme);
    this.#apply();
  }

  #apply() {
    document.documentElement.dataset.theme = this.current;
    // index.html has one tag per system scheme; a fixed theme overrides both.
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')) {
      const scheme = meta.media.includes('dark') ? 'dark' : 'light';
      meta.content = barColors[this.current === 'system' ? scheme : this.current];
    }
  }
}

export const theme = new ThemeSetting();
