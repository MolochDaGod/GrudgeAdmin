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

export type PuterAIMessage = { role: "user" | "assistant" | "system"; content: string };

export interface PuterAI {
  chat(
    prompt: string | PuterAIMessage[],
    options?: { model?: string; stream?: boolean }
  ): Promise<{ message?: { content?: string } } | string>;
}

export interface PuterFS {
  write(path: string, data: string | Blob, options?: { overwrite?: boolean }): Promise<unknown>;
  read(path: string): Promise<Blob>;
  mkdir(path: string, options?: { recursive?: boolean }): Promise<unknown>;
  readdir(path: string): Promise<{ name: string; is_dir?: boolean }[]>;
}

export interface PuterSDK {
  auth: PuterAuth;
  ai: PuterAI;
  fs: PuterFS;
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
