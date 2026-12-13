'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

export type Theme = 'light' | 'dark' | 'cyber' | 'christmas';

const THEMES: Theme[] = ['light', 'dark', 'cyber', 'christmas'];

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme !== 'light');
  document.documentElement.classList.toggle('cyber', theme === 'cyber');
  document.documentElement.classList.toggle('christmas', theme === 'christmas');
}

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  toggleTheme: () => undefined,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    let stored: string | null = null;

    try {
      stored = localStorage.getItem('theme');
    } catch {
      // The toggle still works when browser storage is unavailable.
    }

    const initial: Theme =
      stored && THEMES.includes(stored as Theme)
        ? (stored as Theme)
        : window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';

    setTheme(initial);
    applyTheme(initial);
  }, []);

  const toggleTheme = () => {
    const next: Theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    applyTheme(next);
    setTheme(next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Keep the selected theme for this session when storage is unavailable.
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
