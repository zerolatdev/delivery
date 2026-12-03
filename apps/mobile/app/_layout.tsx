import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ConnectionBanner } from "@/features/connection-status";
import { connectFocusManager } from "@/shared/lib/query/focus-manager";
import { connectOnlineManager } from "@/shared/lib/query/online-manager";
import { createQueryClient } from "@/shared/lib/query/query-client";
import { AppServicesProvider, createAppServices } from "@/shared/lib/services";
import { connectSessionToForeground } from "@/shared/lib/session/connect-foreground";

export default function RootLayout() {
  const [services] = useState(createAppServices);
  const [queryClient] = useState(createQueryClient);

  useEffect(() => {
    const disconnectOnline = connectOnlineManager(services.network);
    const disconnectFocus = connectFocusManager();
    const disconnectSession = connectSessionToForeground(services.session);
    return () => {
      disconnectOnline();
      disconnectFocus();
      disconnectSession();
    };
  }, [services.network, services.session]);

  return (
    <SafeAreaProvider>
      <AppServicesProvider services={services}>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="auto" />
          <View style={{ flex: 1 }}>
            <ConnectionBanner />
            <Stack screenOptions={{ headerShown: false }} />
          </View>
        </QueryClientProvider>
      </AppServicesProvider>
    </SafeAreaProvider>
  );
}
