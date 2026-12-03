import * as Location from "expo-location";
import { createLocationProvider } from "./create-location-provider";
import type { LocationProvider } from "./location-provider";

export function createExpoLocationProvider(): LocationProvider {
  return createLocationProvider({
    getForegroundPermissionsAsync: () => Location.getForegroundPermissionsAsync(),
    requestForegroundPermissionsAsync: () => Location.requestForegroundPermissionsAsync(),
    getLastKnownPositionAsync: (opts) => Location.getLastKnownPositionAsync(opts),
    // Precisión equilibrada: alcanza para un pin de entrega y gasta menos batería.
    getCurrentPositionAsync: () => Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
  });
}
