import { createContext, useContext } from 'react';
import type { Aesthetic } from '@/apis/aesthetics';
import { PURSUIT_STYLES } from '@/constants/pursuitStyles';
import { getPursuitPreferences } from '@/mocks/pursuitPreferences';
import { AccountProfileContext } from '@/routes/AccountProfileContext';
import { demoLogin } from '@/services/auth';

type Catalog = { items?: Aesthetic[]; error?: string; retry?: () => void };

export const AestheticsContext = createContext<Catalog>({});

export function useAesthetics() {
  const catalog = useContext(AestheticsContext);
  const account = useContext(AccountProfileContext);
  if (demoLogin) {
    const demo = getPursuitPreferences();
    const toStyle = (code: keyof typeof PURSUIT_STYLES) => ({
      id: code,
      code,
      display_name: PURSUIT_STYLES[code],
    });
    return {
      ...catalog,
      account,
      hasUnmappedPreferences: false,
      main: toStyle(demo.primaryStyle),
      secondary: demo.secondaryStyles.map(toStyle),
    };
  }
  const preferences = account?.profile.preferences ?? [];
  const mainId = preferences.find(({ role }) => role === 'main')?.aesthetic_id;
  const secondary = preferences.flatMap(({ aesthetic_id, role }) => {
    const style = catalog.items?.find(({ id }) => id === aesthetic_id);
    return style && role === 'sub' ? [style] : [];
  });
  const items = catalog.items;
  const hasUnmappedPreferences =
    items !== undefined &&
    preferences.some(({ aesthetic_id }) => !items.some(({ id }) => id === aesthetic_id));
  return {
    ...catalog,
    account,
    hasUnmappedPreferences,
    main: items?.find(({ id }) => id === mainId),
    secondary,
  };
}
