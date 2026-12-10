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
  return { ...catalog, account, main: catalog.items?.find(({ id }) => id === mainId), secondary };
}
