import Constants from "expo-constants";
import { createContext, type ReactNode, useContext } from "react";
import { createHttpClient, type HttpClient } from "@/shared/api-client/http";
import { resolveApiUrl, resolveSupabaseConfig } from "./config";
import { createExpoLocationProvider } from "./location/expo-location-provider";
import type { LocationProvider } from "./location/location-provider";
import { createExpoNetworkMonitor } from "./network/expo-network-monitor";
import type { NetworkMonitor } from "./network/network-monitor";
import { createExpoLargeSecureStore } from "./secure-storage/expo-large-secure-store";
import { newIdempotencyKey } from "./idempotency";
import { createExpoOutboxStore } from "./outbox/expo-outbox-store";
import { createOutbox, type Outbox, type OutboxHandler } from "./outbox/outbox";
import type { AuthSession } from "./session/auth-session";
import { SupabaseAuthSession } from "./session/supabase-auth-session";

/** Adaptadores que usan las features. Las pruebas o previews pueden inyectar fakes. */
export interface AppServices {
  http: HttpClient;
  network: NetworkMonitor;
  /** Solo primer plano; la pide únicamente la pantalla que la necesita. */
  location: LocationProvider;
  session: AuthSession;
  /** Hechos por enviar cuando haya señal. */
  outbox: Outbox;
}

export interface AppServicesOptions {
  /** Cada feature trae cómo enviar sus acciones; `shared` no conoce features. */
  outboxHandlers?: (http: HttpClient) => readonly OutboxHandler[];
}

export function createAppServices({ outboxHandlers = () => [] }: AppServicesOptions = {}): AppServices {
  const baseUrl = resolveApiUrl({
    // Acceso literal: Expo reemplaza process.env.EXPO_PUBLIC_* al empaquetar.
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
    devHostUri: __DEV__ ? Constants.expoConfig?.hostUri : undefined,
  });
  const supabase = resolveSupabaseConfig({
    url: process.env.EXPO_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  const session = new SupabaseAuthSession(supabase, createExpoLargeSecureStore());
  const http = createHttpClient({
    baseUrl,
    fetch: (input, init) => fetch(input, init),
    getAccessToken: () => session.getAccessToken(),
    onUnauthorized: () => session.signOut(),
  });
  return {
    http,
    network: createExpoNetworkMonitor(),
    location: createExpoLocationProvider(),
    session,
    outbox: createOutbox({
      store: createExpoOutboxStore(),
      handlers: outboxHandlers(http),
      accountId: () => session.currentAccountId(),
      newId: newIdempotencyKey,
    }),
  };
}

const AppServicesContext = createContext<AppServices | null>(null);

export function AppServicesProvider({ services, children }: { services: AppServices; children: ReactNode }) {
  return <AppServicesContext.Provider value={services}>{children}</AppServicesContext.Provider>;
}

export function useAppServices(): AppServices {
  const services = useContext(AppServicesContext);
  if (!services) throw new Error("useAppServices fuera de AppServicesProvider");
  return services;
}
