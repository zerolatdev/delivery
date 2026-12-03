import * as aesjs from "aes-js";

/** Almacén seguro del sistema (Keychain / Keystore): valores chicos. */
export interface SecureKeyStore {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

/** Almacén plano sin límite de tamaño (AsyncStorage). */
export interface PlainStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Interfaz de `storage` que espera supabase-js. */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/**
 * Patrón de la guía de Supabase para Expo: SecureStore no admite valores de más de 2048 bytes y la
 * sesión (JSON con tokens) suele pasarlos. Se cifra el valor con AES-256 (CTR) y una clave aleatoria
 * por ítem guardada en SecureStore; el texto cifrado va a AsyncStorage.
 */
export class LargeSecureStore implements KeyValueStorage {
  constructor(
    private readonly secure: SecureKeyStore,
    private readonly plain: PlainStore,
    private readonly randomBytes: (length: number) => Uint8Array,
  ) {}

  async getItem(key: string): Promise<string | null> {
    const [encrypted, hexKey] = await Promise.all([this.plain.getItem(key), this.secure.getItemAsync(secureKey(key))]);
    if (!encrypted || !hexKey) return null;
    const cipher = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(hexKey), new aesjs.Counter(1));
    return aesjs.utils.utf8.fromBytes(cipher.decrypt(aesjs.utils.hex.toBytes(encrypted)));
  }

  async setItem(key: string, value: string): Promise<void> {
    const encryptionKey = this.randomBytes(256 / 8);
    const cipher = new aesjs.ModeOfOperation.ctr(encryptionKey, new aesjs.Counter(1));
    const encrypted = cipher.encrypt(aesjs.utils.utf8.toBytes(value));
    await this.secure.setItemAsync(secureKey(key), aesjs.utils.hex.fromBytes(encryptionKey));
    await this.plain.setItem(key, aesjs.utils.hex.fromBytes(encrypted));
  }

  async removeItem(key: string): Promise<void> {
    await Promise.all([this.plain.removeItem(key), this.secure.deleteItemAsync(secureKey(key))]);
  }
}

// SecureStore solo admite claves alfanuméricas, ".", "-" y "_".
const secureKey = (key: string) => `enc.${key.replace(/[^\w.-]/g, "_")}`;
