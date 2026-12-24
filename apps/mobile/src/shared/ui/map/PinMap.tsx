import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Polygon, type Region } from "react-native-maps";
import { Text } from "../Text";
import { colors } from "../tokens";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PinMapProps {
  /** Dónde abre el mapa. */
  initialCenter: LatLng;
  /** Si cambia, el mapa se mueve ahí (p. ej. «usar mi ubicación»). */
  recenterTo?: LatLng | null;
  /** Se llama cuando la persona termina de mover el mapa: el pin fijo marca el centro. */
  onCenterChange(center: LatLng): void;
  /** Zonas atendidas, dibujadas como referencia. */
  areas?: readonly { id: string; ring: readonly LatLng[] }[];
}

// ~1,5 km de alto: se ve el barrio y se distinguen las calles.
const DELTA = 0.012;
const region = (c: LatLng): Region => ({ latitude: c.lat, longitude: c.lng, latitudeDelta: DELTA, longitudeDelta: DELTA });

/**
 * Mapa con un pin fijo en el centro: se mueve el mapa, no el pin (más fácil con un dedo).
 * Solo esta carpeta importa react-native-maps: cambiar de proveedor no toca las features.
 */
export function PinMap({ initialCenter, recenterTo, onCenterChange, areas = [] }: PinMapProps) {
  const map = useRef<MapView>(null);
  useEffect(() => {
    if (recenterTo) map.current?.animateToRegion(region(recenterTo), 400);
  }, [recenterTo]);

  return (
    <View style={styles.container}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={region(initialCenter)}
        onRegionChangeComplete={(r) => onCenterChange({ lat: r.latitude, lng: r.longitude })}
        toolbarEnabled={false}
      >
        {areas.map((area) => (
          <Polygon
            key={area.id}
            coordinates={area.ring.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
            strokeColor={colors.primary}
            fillColor="rgba(29, 78, 216, 0.08)"
            strokeWidth={2}
          />
        ))}
      </MapView>
      <View pointerEvents="none" style={styles.pinWrap}>
        <Text style={styles.pin} accessibilityElementsHidden>
          📍
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 280, borderRadius: 12, overflow: "hidden" },
  pinWrap: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  // La punta del emoji queda en el centro del mapa.
  pin: { fontSize: 36, marginBottom: 36 },
});
