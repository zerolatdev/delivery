// Spike 02#0c, parte (b): ¿`resend type=signup` envía el correo a un usuario creado con la API admin?
// Uso: SPIKE_EMAIL=... node --env-file=.env spikes/supabase-resend.mjs [create|status|delete] [id]
import { randomUUID } from "node:crypto";

const base = `${process.env.SUPABASE_URL}/auth/v1`;
const key = process.env.SUPABASE_SECRET_KEY;
const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
const call = async (method, path, body) => {
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  return { status: res.status, json: await res.json().catch(() => ({})) };
};
const brief = ({ status, json }) => ({ status, error_code: json.error_code ?? json.code, msg: json.msg ?? json.message });
const [mode, givenId] = process.argv.slice(2);

if (mode === "create") {
  const id = randomUUID();
  const c = await call("POST", "/admin/users", { id, email: process.env.SPIKE_EMAIL, password: `Spike-${randomUUID()}`, email_confirm: false });
  console.log("createUser:", { ...brief(c), id_respetado: c.json.id === id, confirmation_sent_at: c.json.confirmation_sent_at ?? null });
  if (c.status >= 300) process.exit(1);
  console.log("id:", id);
  console.log("resend:", brief(await call("POST", "/resend", { type: "signup", email: process.env.SPIKE_EMAIL })));
} else if (mode === "status") {
  const u = await call("GET", `/admin/users/${givenId}`);
  console.log({ status: u.status, email_confirmado: Boolean(u.json.email_confirmed_at), confirmation_sent_at: u.json.confirmation_sent_at ?? null });
} else if (mode === "delete") {
  console.log("borrado:", (await call("DELETE", `/admin/users/${givenId}`)).status, "después:", (await call("GET", `/admin/users/${givenId}`)).status);
}
