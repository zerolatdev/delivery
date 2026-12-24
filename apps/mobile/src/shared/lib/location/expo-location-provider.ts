import * as Location from "expo-location";
import { createLocationProvider } from "./create-location-provider";
import type { LocationProvider } from "./location-provider";

export function createExpoLocationProvider(): LocationProvider {
  return createLocationProvider({
    getForegroundPermissionsAsync: () => Location.getForegroundPermissionsAsync(),
    requestForegroundPermissionsAsync: () => Location.requestForegroundPermissionsAsync(),
    getLastKnownPositionAsync: (opts) => Location.getLastKnownPositionAsync(opts),
    // Equilibrada (~100 m) alcanza para un pin de entrega y gasta menos; el seguimiento necesita la fina.
    getCurrentPositionAsync: ({ precise }) =>
      Location.getCurrentPositionAsync({ accuracy: precise ? Location.Accuracy.High : Location.Accuracy.Balanced }),
  });
}
