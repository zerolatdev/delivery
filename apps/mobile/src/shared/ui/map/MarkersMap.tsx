import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { colors, radius } from "../tokens";
import type { LatLng } from "./PinMap";

export interface MapMarker {
  id: string;
  at: LatLng;
  label: string;
  tone: "primary" | "success";
}

const toCoordinate = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });

/** Mapa de solo lectura con marcadores. Se encuadra al abrir; después la persona lo mueve a gusto. */
export function MarkersMap({ markers }: { markers: readonly MapMarker[] }) {
  const map = useRef<MapView>(null);
  return (
    <View style={styles.container}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        toolbarEnabled={false}
        onMapReady={() =>
          map.current?.fitToCoordinates(
            markers.map((m) => toCoordinate(m.at)),
            { edgePadding: { top: 60, right: 40, bottom: 40, left: 40 }, animated: false },
          )
        }
      >
        {markers.map((m) => (
          <Marker key={m.id} coordinate={toCoordinate(m.at)} title={m.label} pinColor={colors[m.tone]} />
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({ container: { height: 240, borderRadius: radius.md, overflow: "hidden" } });
