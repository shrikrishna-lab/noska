export interface UsernameClaimProfile {
  username?: string | null;
  username_prompt_dismissed_at?: string | null;
}

export interface UsernameClaimGateInput {
  profileLoaded: boolean;
  profileError: boolean;
  profile: UsernameClaimProfile | null;
  isMobile: boolean;
}

/**
 * Single source of truth for whether the desktop "Choose your username" modal
 * should open. Loading or errored profile fetches never trigger the modal.
 */
export function shouldShowUsernameClaimModal({
  profileLoaded,
  profileError,
  profile,
  isMobile,
}: UsernameClaimGateInput): boolean {
  if (isMobile || !profileLoaded || profileError || !profile) {
    return false;
  }
  return !profile.username && !profile.username_prompt_dismissed_at;
}
