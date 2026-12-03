import "react-native-get-random-values";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { LargeSecureStore } from "./large-secure-store";

export function createExpoLargeSecureStore(): LargeSecureStore {
  return new LargeSecureStore(
    {
      getItemAsync: (key) => SecureStore.getItemAsync(key),
      // Solo con el teléfono desbloqueado; no viaja a otro dispositivo en un respaldo.
      setItemAsync: (key, value) =>
        SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
      deleteItemAsync: (key) => SecureStore.deleteItemAsync(key),
    },
    AsyncStorage,
    (length) => crypto.getRandomValues(new Uint8Array(length)),
  );
}
