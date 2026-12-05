
import "dotenv/config";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
const caPath = process.env.SUPABASE_CA_CERT_PATH;

if (!connectionString || !caPath) {
  throw new Error(
    "Falta DATABASE_URL o SUPABASE_CA_CERT_PATH"
  );
}

const url = new URL(connectionString);

// Evitar que los parámetros de la URL
// sobrescriban nuestra configuración SSL.
for (const param of [
  "sslmode",
  "sslrootcert",
  "sslcert",
  "sslkey",
  "ssl"
]) {
  url.searchParams.delete(param);
}

const ca = readFileSync(resolve(caPath), "utf8");

export const pool = new Pool({
  connectionString: url.toString(),
  ssl: {
    ca,
    rejectUnauthorized: true
  },
  max: 5,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000
});
