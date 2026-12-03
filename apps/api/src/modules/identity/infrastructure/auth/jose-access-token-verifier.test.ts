import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";
import { afterAll, describe, expect, it } from "vitest";
import { accessTokenVerifierContract } from "../../../../../test/contracts/access-token-verifier.contract.js";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { JoseAccessTokenVerifier } from "./jose-access-token-verifier.js";

const ACCOUNT_ID = "c24554fe-1403-46fa-b32d-d337bec7803d";
const servers: Server[] = [];
afterAll(() => Promise.all(servers.map((s) => new Promise((done) => s.close(done)))));

/** Un "Supabase" local: publica el JWKS en la misma ruta y firma tokens como lo hace Supabase Auth (ES256). */
async function localSupabase() {
  const kid = "test-key";
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const jwks = { keys: [{ ...(await exportJWK(publicKey)), kid, alg: "ES256", use: "sig" }] };
  const server = createServer((req, res) => {
    if (req.url !== "/auth/v1/.well-known/jwks.json") return void res.writeHead(404).end();
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(jwks));
  });
  servers.push(server);
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const sign = (claims: JWTPayload & { sub?: string }, key: CryptoKey = privateKey, alg = "ES256") => {
    const { sub = ACCOUNT_ID, iss = `${url}/auth/v1`, aud = "authenticated", exp = "1h", ...rest } = claims;
    return new SignJWT({ role: "authenticated", is_anonymous: false, ...rest })
      .setProtectedHeader({ alg, kid })
      .setSubject(sub)
      .setIssuer(iss)
      .setAudience(aud)
      .setIssuedAt()
      .setExpirationTime(exp as string | number)
      .sign(key);
  };
  return { url, sign };
}

accessTokenVerifierContract("FakeAccessTokenVerifier", async () => {
  const verifier = new FakeAccessTokenVerifier();
  return {
    verifier,
    issue: async (accountId) => verifier.issue(accountId),
    rejected: async () => ({ "no emitido": "fake-desconocido" }),
  };
});

accessTokenVerifierContract("JoseAccessTokenVerifier", async () => {
  const supabase = await localSupabase();
  const { privateKey: otherKey } = await generateKeyPair("ES256");
  return {
    verifier: new JoseAccessTokenVerifier(supabase.url),
    issue: (sub) => supabase.sign({ sub }),
    rejected: async () => ({
      vencido: await supabase.sign({ exp: Math.floor(Date.now() / 1000) - 60 }),
      "otro emisor": await supabase.sign({ iss: "https://otro.supabase.co/auth/v1" }),
      "otra audiencia": await supabase.sign({ aud: "anon" }),
      "firmado con otra clave": await supabase.sign({}, otherKey),
      "firmado con HS256": await supabase.sign({}, new TextEncoder().encode("x".repeat(32)) as never, "HS256"),
      anónimo: await supabase.sign({ is_anonymous: true }),
      "sub que no es UUID": await supabase.sign({ sub: "admin" }),
    }),
  };
});

describe("JoseAccessTokenVerifier sin acceso al proveedor", () => {
  it("devuelve AUTH_PROVIDER_UNAVAILABLE si no puede leer el JWKS", async () => {
    const supabase = await localSupabase();
    const token = await supabase.sign({});
    // Puerto 9 (discard): nada escucha, la conexión se rechaza.
    const result = await new JoseAccessTokenVerifier("http://127.0.0.1:9").verify(token);
    expect(result).toMatchObject({ ok: false, error: { kind: "unavailable", code: "AUTH_PROVIDER_UNAVAILABLE" } });
  });
});
