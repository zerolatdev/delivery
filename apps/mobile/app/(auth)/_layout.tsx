import { Stack } from "expo-router";

// Sin sesión se entra por la bienvenida (crear cuenta / iniciar sesión). Sin esto expo-router abre la
// primera ruta del grupo en orden alfabético (`legal`, luego `login`) y "Crear cuenta" no se ve.
export const unstable_settings = { initialRouteName: "welcome" };

export default function Layout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
