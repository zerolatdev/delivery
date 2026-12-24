import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useNavigationState } from "@/features/account";
import { ConnectionBanner } from "@/features/connection-status";
import { courierOutboxHandlers } from "@/features/courier-deliveries";
import { onForeground } from "@/shared/lib/on-foreground";
import { connectOutbox } from "@/shared/lib/outbox/connect-outbox";
import { connectFocusManager } from "@/shared/lib/query/focus-manager";
import { connectOnlineManager } from "@/shared/lib/query/online-manager";
import { createQueryClient } from "@/shared/lib/query/query-client";
import { AppServicesProvider, createAppServices } from "@/shared/lib/services";
import { connectSessionToForeground } from "@/shared/lib/session/connect-foreground";

// El splash queda hasta saber a qué grupo de rutas entrar (sin parpadeo de la bienvenida).
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const [services] = useState(() => createAppServices({ outboxHandlers: (http) => courierOutboxHandlers(http, queryClient) }));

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

  return (
    <SafeAreaProvider>
      <AppServicesProvider services={services}>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="auto" />
          <View style={{ flex: 1 }}>
            <ConnectionBanner />
            <RootNavigator />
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
