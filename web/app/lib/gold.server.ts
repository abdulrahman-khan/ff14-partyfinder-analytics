import { stat } from "node:fs/promises";
import path from "node:path";
import { DuckDBInstance, type DuckDBValue } from "@duckdb/node-api";

const GOLD_DIR = path.resolve(process.env.FF14_GOLD ?? "../warehouse/data/gold").replaceAll("\\", "/");

const database = DuckDBInstance.create(":memory:");

export const publishedAt = async () => (await stat(`${GOLD_DIR}/parties.parquet`)).mtimeMs;

/** Runs SQL over the published gold files. Write a table as {name}; cast sums to INTEGER or DOUBLE. */
export async function gold<T>(sql: string, params: Record<string, DuckDBValue> = {}): Promise<T[]> {
  const connection = await (await database).connect();
  try {
    const query = sql.replace(/\{(\w+)\}/g, (_, table) => `read_parquet('${GOLD_DIR}/${table}.parquet')`);
    const used = Object.fromEntries(Object.entries(params).filter(([name]) => new RegExp(`\\$${name}\\b`).test(query)));
    const reader = await connection.runAndReadAll(query, used);
    return reader.getRowObjectsJS() as T[];
  } finally {
    connection.closeSync();
  }
}
