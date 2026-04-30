export interface PuterUser {
  uuid: string;
  username: string;
  email?: string;
  email_confirmed?: boolean;
}

export interface PuterAuth {
  isSignedIn(): boolean;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  getUser(): Promise<PuterUser>;
}

export interface PuterSDK {
  auth: PuterAuth;
}

declare global {
  interface Window {
    puter: PuterSDK;
  }
}

export function getPuter(): PuterSDK {
  if (typeof window === "undefined" || !window.puter) {
    throw new Error("Puter.js SDK not loaded");
  }
  return window.puter;
}
