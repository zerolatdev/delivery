import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ME_QUERY_KEY, useNavigationState } from "@/features/account";
import { ConnectionBanner } from "@/features/connection-status";
import { AVAILABILITY_QUERY_KEY } from "@/features/courier-availability";
import { courierOutboxHandlers, MY_DELIVERY_QUERY_KEY } from "@/features/courier-deliveries";
import { onForeground } from "@/shared/lib/on-foreground";
import { connectOutbox } from "@/shared/lib/outbox/connect-outbox";
import { connectFocusManager } from "@/shared/lib/query/focus-manager";
import { createOfflineCache } from "@/shared/lib/query/offline-cache";
import { connectOnlineManager } from "@/shared/lib/query/online-manager";
import { createQueryClient } from "@/shared/lib/query/query-client";
import { createExpoLargeSecureStore } from "@/shared/lib/secure-storage/expo-large-secure-store";
import { AppServicesProvider, createAppServices } from "@/shared/lib/services";
import { connectSessionToForeground } from "@/shared/lib/session/connect-foreground";

// El splash queda hasta saber a qué grupo de rutas entrar (sin parpadeo de la bienvenida).
void SplashScreen.preventAutoHideAsync();

// Lo mínimo para que un repartidor siga con su entrega si reabre la app sin señal.
const OFFLINE_KEYS = [ME_QUERY_KEY, AVAILABILITY_QUERY_KEY, MY_DELIVERY_QUERY_KEY];

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const [services] = useState(() => createAppServices({ outboxHandlers: (http) => courierOutboxHandlers(http, queryClient) }));
  const [offlineCache] = useState(() =>
    createOfflineCache({ queryClient, storage: createExpoLargeSecureStore(), session: services.session, keys: OFFLINE_KEYS }),
  );
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    const disconnectOnline = connectOnlineManager(services.network);
    const disconnectFocus = connectFocusManager();
    const disconnectSession = connectSessionToForeground(services.session);
    const disconnectOutbox = connectOutbox(services.outbox, { network: services.network, session: services.session, onForeground });
    return () => {
      disconnectOnline();
      disconnectFocus();
      disconnectSession();
      disconnectOutbox();
    };
  }, [services.network, services.outbox, services.session]);

  // El splash sigue visible: así la primera pantalla ya sale con los datos guardados.
  useEffect(() => {
    void offlineCache.restore().then(() => setRestored(true));
    return offlineCache.connect();
  }, [offlineCache]);

  return (
    <SafeAreaProvider>
      <AppServicesProvider services={services}>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="auto" />
          <View style={{ flex: 1 }}>
            <ConnectionBanner />
            {restored && <RootNavigator />}
          </View>
        </QueryClientProvider>
      </AppServicesProvider>
    </SafeAreaProvider>
  );
}

/** Cada grupo de rutas solo existe para su estado: un enlace a otro grupo redirige al permitido. */
function RootNavigator() {
  const { state } = useNavigationState();
  const loading = state.kind === "loading";

  useEffect(() => {
    if (!loading) void SplashScreen.hideAsync();
  }, [loading]);
  if (loading) return null;

  const area = state.kind === "area" ? state.area : null;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={state.kind === "signed_out"}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={area === "admin"}>
        <Stack.Screen name="(admin)" />
      </Stack.Protected>
      <Stack.Protected guard={area === "customer"}>
        <Stack.Screen name="(customer)" />
      </Stack.Protected>
      <Stack.Protected guard={area === "merchant"}>
        <Stack.Screen name="(merchant)" />
      </Stack.Protected>
      <Stack.Protected guard={area === "courier"}>
        <Stack.Screen name="(courier)" />
      </Stack.Protected>
      <Stack.Protected guard={state.kind === "accept_terms"}>
        <Stack.Screen name="accept-terms" />
      </Stack.Protected>
      <Stack.Protected guard={state.kind === "pending"}>
        <Stack.Screen name="pending" />
      </Stack.Protected>
      <Stack.Protected guard={state.kind === "unavailable"}>
        <Stack.Screen name="unavailable" />
      </Stack.Protected>
      <Stack.Protected guard={state.kind === "set_password"}>
        <Stack.Screen name="set-password" />
      </Stack.Protected>
      {/* Destino de los enlaces de correo: disponible en cualquier estado. */}
      <Stack.Screen name="auth-callback" />
    </Stack>
  );
}
