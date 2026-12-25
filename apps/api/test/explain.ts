import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "../src/platform/db/index.js";

interface PlanNode {
  readonly "Node Type": string;
  readonly "Index Name"?: string;
  readonly Plans?: readonly PlanNode[];
}

const flatten = (node: PlanNode): PlanNode[] => [node, ...(node.Plans ?? []).flatMap(flatten)];

/** Ejecuta `run` contra la base y devuelve los nodos del plan de la consulta que emitió de verdad (no una copia). */
export async function planOf(db: Db, run: (db: Db) => Promise<unknown>): Promise<{ nodes: string[]; indexes: string[] }> {
  const client = (db as unknown as { $client: PGlite }).$client;
  const queries: { query: string; params: unknown[] }[] = [];
  await run(drizzle({ client, logger: { logQuery: (query, params) => queries.push({ query, params }) } }));
  const [only, ...others] = queries;
  if (!only || others.length > 0) throw new Error(`Se esperaba una consulta y hubo ${queries.length}`);
  const { rows } = await client.query<{ "QUERY PLAN": [{ Plan: PlanNode }] }>(`explain (format json) ${only.query}`, only.params);
  const nodes = flatten(rows[0]!["QUERY PLAN"][0].Plan);
  return { nodes: nodes.map((n) => n["Node Type"]), indexes: nodes.flatMap((n) => n["Index Name"] ?? []) };
}
