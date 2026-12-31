'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

type Theme = 'light' | 'dark' | 'cyber' | 'christmas';

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme !== 'light');
  document.documentElement.classList.toggle('cyber', theme === 'cyber');
  document.documentElement.classList.toggle('christmas', theme === 'christmas');
}

interface ThemeContextType {
  theme: Theme;
  nextTheme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  nextTheme: 'dark',
  toggleTheme: () => undefined,
});

export function ThemeProvider({
  children,
  christmasEnabled = false,
}: {
  children: ReactNode;
  christmasEnabled?: boolean;
}) {
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    let stored: string | null = null;

    try {
      stored = localStorage.getItem('theme');
    } catch {
      // The toggle still works when browser storage is unavailable.
    }

    const initial: Theme =
      stored === 'light' ||
      stored === 'dark' ||
      stored === 'cyber' ||
      (christmasEnabled && stored === 'christmas')
        ? stored
        : christmasEnabled
          ? 'christmas'
          : window.matchMedia?.('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light';

    setTheme(initial);
    applyTheme(initial);
  }, [christmasEnabled]);

  const nextTheme: Theme =
    theme === 'light'
      ? 'dark'
      : theme === 'dark'
        ? 'cyber'
        : theme === 'cyber' && christmasEnabled
          ? 'christmas'
          : 'light';

  const toggleTheme = () => {
    applyTheme(nextTheme);
    setTheme(nextTheme);
    try {
      localStorage.setItem('theme', nextTheme);
    } catch {
      // Keep the selected theme for this session when storage is unavailable.
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, nextTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
