import { useEffect } from 'react';
import { usePublicConfig } from './useSession';

/** Applies org.theme.accent as a CSS variable and sets the page title. */
export function useTheme(): void {
  const { data } = usePublicConfig();
  useEffect(() => {
    if (!data) return;
    document.documentElement.style.setProperty('--accent', data.org.theme.accent);
    document.title = `${data.org.shortName} Planner`;
  }, [data]);
}
