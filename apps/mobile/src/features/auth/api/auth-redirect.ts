import * as Linking from "expo-linking";

/**
 * Dónde vuelven los enlaces de correo de Supabase (confirmación, recuperar contraseña).
 * `appdelivery://auth-callback` en builds; `exp://…/--/auth-callback` en Expo Go.
 * Debe estar en las Redirect URLs del proyecto de Supabase.
 */
export function authRedirectUrl(): string {
  return Linking.createURL("auth-callback");
}
