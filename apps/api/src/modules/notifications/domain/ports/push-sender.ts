export interface PushMessage {
  readonly to: string;
  readonly title: string;
  /** Sin datos personales: el contenido pasa por Expo, Apple y Google (encargados). */
  readonly body: string;
  readonly data?: Readonly<Record<string, string>>;
}

export type PushOutcome =
  | { readonly status: "accepted"; readonly ticketId: string }
  /** El dispositivo ya no existe (app desinstalada, token vencido): hay que borrarlo. */
  | { readonly status: "invalid_token" }
  | { readonly status: "failed"; readonly retryable: boolean; readonly reason: string };

export interface PushSender {
  /** Un resultado por mensaje, en el mismo orden. No lanza por fallos del proveedor: los devuelve. */
  send(messages: readonly PushMessage[]): Promise<readonly PushOutcome[]>;
}

export const PUSH_SENDER = Symbol("PUSH_SENDER");
