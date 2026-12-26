import { createContext, useContext, type ReactNode } from "react";
import type { AiProvider } from "../../../shared/aiProviders";
import type { VocabSelection } from "../../../shared/vocab";
import { useApi } from "./useApi";

export interface Profile {
  id: string;
  display_name: string;
  target_band: number;
  exam_date: string | null;
  vocab_new_per_day: number;
  /** Selection introduced first in the daily session; null = normal order. */
  vocab_focus: VocabSelection | null;
  /** AI service that corrects this profile's answers; null = no key in .env. */
  ai_provider: AiProvider | null;
  attempts: number;
  last_activity: string | null;
}

const ProfilesCtx = createContext<{ profiles: Profile[] | null; error: unknown; reload: () => Promise<void> }>({ profiles: null, error: null, reload: async () => {} });

/** The profiles stored on the server, shared by the navigation, Settings and the profile screen. */
export function ProfilesProvider({ children }: { children: ReactNode }) {
  const { data, error, reload } = useApi<Profile[]>("/api/users");
  return <ProfilesCtx.Provider value={{ profiles: data, error, reload }}>{children}</ProfilesCtx.Provider>;
}

export const useProfiles = () => useContext(ProfilesCtx);
