import { invoke } from '@tauri-apps/api/core';

/** Secrets kept in the macOS Keychain, out of the webview's localStorage. */
export interface SecretStore {
  get(name: string): Promise<string | null>;
  set(name: string, secret: string): Promise<void>;
  delete(name: string): Promise<void>;
}

export const tauriKeychain: SecretStore = {
  get: (name) => invoke<string | null>('keychain_get', { name }),
  set: (name, secret) => invoke('keychain_set', { name, secret }),
  delete: (name) => invoke('keychain_delete', { name }),
};
