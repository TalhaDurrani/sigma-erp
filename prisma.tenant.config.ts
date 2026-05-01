import "dotenv/config";
import { defineConfig } from "prisma/config";

// Used for tenant schema commands.
// Run with: npx prisma migrate dev --config prisma.tenant.config.ts
export default defineConfig({
  schema: "prisma/schemas/tenant.prisma",
  migrations: {
    path: "prisma/migrations/tenant",
  },
  datasource: {
    url: process.env["TENANT_DATABASE_URL"]!,
  },
});
