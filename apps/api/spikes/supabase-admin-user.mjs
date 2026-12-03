// Spike 02#0c (borrador, no se mergea): ¿la API admin de Supabase Auth acepta un `id` fijo
// y cómo se envía el correo de confirmación a un usuario creado desde el servidor?
// Uso: node --env-file=.env spikes/supabase-admin-user.mjs
import { randomUUID } from "node:crypto";

const base = `${process.env.SUPABASE_URL}/auth/v1`;
const key = process.env.SUPABASE_SECRET_KEY;
const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

async function call(method, path, body) {
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}
// Solo códigos y banderas: nada de tokens, enlaces ni correos en la salida.
const summary = ({ status, json }) => ({
  status,
  error_code: json.error_code ?? json.code,
  msg: json.msg ?? json.message,
});

const id = randomUUID();
const email = `spike-${id.slice(0, 8)}@example.com`;
const password = `Spike-${randomUUID()}`;
const created = [];

try {
  const c1 = await call("POST", "/admin/users", { id, email, password, email_confirm: false });
  if (c1.status < 300) created.push(id);
  console.log("1. createUser con id fijo:", {
    ...summary(c1),
    id_respetado: c1.json.id === id,
    email_confirmado: Boolean(c1.json.email_confirmed_at),
    confirmation_sent_at: c1.json.confirmation_sent_at ?? null,
  });

  console.log("2. reintento idéntico (mismo id y email):", summary(await call("POST", "/admin/users", { id, email, password, email_confirm: false })));

  const otherEmail = `spike-${randomUUID().slice(0, 8)}@example.com`;
  const c3 = await call("POST", "/admin/users", { id, email: otherEmail, password, email_confirm: false });
  if (c3.status < 300) created.push(c3.json.id);
  console.log("3. mismo id, otro email:", summary(c3));

  const otherId = randomUUID();
  const c4 = await call("POST", "/admin/users", { id: otherId, email, password, email_confirm: false });
  if (c4.status < 300) created.push(otherId);
  console.log("4. otro id, mismo email:", summary(c4));

  console.log("5. resend type=signup al usuario creado por admin:", summary(await call("POST", "/resend", { type: "signup", email })));

  const g = await call("POST", "/admin/generate_link", { type: "signup", email, password });
  console.log("6. generate_link type=signup:", {
    ...summary(g),
    trae_action_link: Boolean(g.json.action_link ?? g.json.properties?.action_link),
    mismo_usuario: (g.json.id ?? g.json.user?.id) === id,
  });

  const u = await call("GET", `/admin/users/${id}`);
  console.log("7. estado final del usuario:", {
    status: u.status,
    email_confirmado: Boolean(u.json.email_confirmed_at),
    confirmation_sent_at: u.json.confirmation_sent_at ?? null,
  });
} finally {
  for (const userId of created) {
    const d = await call("DELETE", `/admin/users/${userId}`);
    const after = await call("GET", `/admin/users/${userId}`);
    console.log("limpieza:", { borrado: d.status, despues: after.status });
  }
}
