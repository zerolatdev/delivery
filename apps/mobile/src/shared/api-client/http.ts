import type { ZodType } from "zod";
import { ApiError } from "./errors";

const DEFAULT_TIMEOUT_MS = 15_000;

export interface RequestOptions<T> {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  schema: ZodType<T>;
  timeoutMs?: number;
  /** Cancelación externa (TanStack Query pasa la suya). */
  signal?: AbortSignal;
  /** Ruta protegida: envía el access token de la sesión. */
  auth?: boolean;
  /** Cabeceras extra, p. ej. Idempotency-Key. No pisan Authorization. */
  headers?: Record<string, string>;
}

export interface HttpClient {
  request<T>(path: string, options: RequestOptions<T>): Promise<T>;
}

export interface HttpClientDeps {
  baseUrl: string;
  fetch: typeof fetch;
  getAccessToken?: () => Promise<string | null>;
  /** El API rechazó el token (cuenta eliminada, sesión revocada): cerrar la sesión local. */
  onUnauthorized?: () => Promise<void>;
}

export function createHttpClient(deps: HttpClientDeps): HttpClient {
  return {
    async request<T>(path: string, options: RequestOptions<T>): Promise<T> {
      const headers: Record<string, string> = {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...options.headers,
      };
      if (options.auth) {
        const token = await deps.getAccessToken?.();
        if (!token) throw new ApiError("http", 401, `${path} exige sesión`);
        headers.Authorization = `Bearer ${token}`;
      }

      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
      const forwardAbort = () => controller.abort();
      options.signal?.addEventListener("abort", forwardAbort);

      // El timeout cubre también el cuerpo: con señal débil pueden llegar las cabeceras y nunca el resto.
      const aborted = new Promise<never>((_, reject) => {
        controller.signal.addEventListener("abort", () => reject(new Error("aborted")));
      });
      const exchange = async () => {
        const response = await deps.fetch(`${deps.baseUrl}${path}`, {
          method: options.method ?? "GET",
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
          signal: controller.signal,
        });
        return { response, text: await response.text() };
      };
      let result: Awaited<ReturnType<typeof exchange>>;
      try {
        result = await Promise.race([exchange(), aborted]);
      } catch (error) {
        if (timedOut) throw new ApiError("timeout", null, `Sin respuesta de ${path}`);
        if (options.signal?.aborted) throw error;
        throw new ApiError("network", null, `No se pudo conectar con ${path}`);
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener("abort", forwardAbort);
      }

      const { response, text } = result;
      const body = parseJson(text);
      if (!response.ok) {
        if (response.status === 401 && options.auth) await deps.onUnauthorized?.();
        throw new ApiError("http", response.status, `${path} respondió ${response.status}`, body);
      }
      const parsed = options.schema.safeParse(body);
      if (!parsed.success) {
        throw new ApiError("contract", response.status, `${path} no cumple el contrato`, body);
      }
      return parsed.data;
    },
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
