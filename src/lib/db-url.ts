import type { PoolConfig } from "pg";

export function buildPgPoolConfig(): PoolConfig {
  const raw =
    process.env.DATABASE_URL ??
    process.env.POSTGRES_PRISMA_URL ??
    process.env.POSTGRES_URL;

  if (!raw) {
    return {};
  }

  try {
    const parsed = new URL(raw);
    const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();
    const isLocalHost =
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1";

    const disableSsl = sslMode === "disable" || (isLocalHost && !sslMode);

    if (!disableSsl) {
      // Remove sslmode from URL so pg-connection-string does not coerce
      // `require` into `verify-full` against managed pooler certificates.
      parsed.searchParams.delete("sslmode");
      return {
        connectionString: parsed.toString(),
        ssl: { rejectUnauthorized: false },
        max: 5,
      };
    }

    return {
      connectionString: raw,
      max: 5,
    };
  } catch {
    return { connectionString: raw, max: 5 };
  }
}
