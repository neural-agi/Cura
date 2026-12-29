import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export function connect(url: string, max = 4) {
  const client = postgres(url, { max, prepare: false, idle_timeout: 20, connect_timeout: 10 });
  return { db: drizzle(client, { schema }), client };
}

let connection: ReturnType<typeof connect> | undefined;
export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing");
  return (connection ??= connect(url)).db;
}

export type Database = ReturnType<typeof database>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DatabaseExecutor = Database | Transaction;
