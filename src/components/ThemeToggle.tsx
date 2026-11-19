import { useEffect, useState } from 'react';
import { IconMoon, IconSun } from './Icons';

type Theme = 'auto' | 'light' | 'dark';

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem('empleo-it-theme');
    return stored === 'light' || stored === 'dark' ? stored : 'auto';
  });

  useEffect(() => {
    applyTheme(theme);
    if (theme === 'auto') localStorage.removeItem('empleo-it-theme');
    else localStorage.setItem('empleo-it-theme', theme);
  }, [theme]);

  const toggle = () => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = theme === 'dark' || (theme === 'auto' && dark);
    setTheme(isDark ? 'light' : 'dark');
  };

  return [theme, toggle];
}

export function ThemeToggle() {
  const [theme, toggle] = useTheme();
  const label = theme === 'auto' ? 'Tema del sistema' : theme === 'dark' ? 'Tema oscuro' : 'Tema claro';
  return (
    <button type="button" className="icon-btn" onClick={toggle} title={label} aria-label={label}>
      {theme === 'dark' ? <IconSun /> : <IconMoon />}
    </button>
  );
}
