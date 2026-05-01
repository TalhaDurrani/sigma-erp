import "dotenv/config";
import { defineConfig } from "prisma/config";

// This config is used when running master schema commands.
// For tenant schema commands, pass: --config prisma.tenant.config.ts
export default defineConfig({
  schema: "prisma/schemas/master.prisma",
  migrations: {
    path: "prisma/migrations/master",
  },
  datasource: {
    url: process.env["MASTER_DATABASE_URL"]!,
  },
});
