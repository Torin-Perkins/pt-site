import { useLiveDoc } from "./useFirestore";

/** settings/app: app-wide switches an admin flips. A missing document means billing is off. */
export interface AppSettings {
  id: string;
  billingEnabled?: boolean;
}

export function useAppSettings() {
  const s = useLiveDoc<AppSettings>("settings/app");
  return { loading: s.loading, billing: s.data?.billingEnabled === true };
}
