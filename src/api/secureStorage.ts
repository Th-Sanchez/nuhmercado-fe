import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { TokenStorage } from './tokenStore';

const webMemoryFallback = new Map<string, string>();

function canUseLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export const secureStorage: TokenStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      if (canUseLocalStorage()) {
        return window.localStorage.getItem(key);
      }
      return webMemoryFallback.get(key) ?? null;
    }
    return SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (canUseLocalStorage()) {
        window.localStorage.setItem(key, value);
      } else {
        webMemoryFallback.set(key, value);
      }
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },

  async deleteItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (canUseLocalStorage()) {
        window.localStorage.removeItem(key);
      } else {
        webMemoryFallback.delete(key);
      }
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};
