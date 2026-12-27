import type { PrismaClient } from "../../../prisma/generated/tenant";
export function accrualPeriods(year: number, frequency: "ANNUAL" | "BIANNUAL" | "MONTHLY", annualCents: number, today: string, joined: string): { date: string; target: number }[];
export function companyToday(timezone: string): string;
export function applyBranchAccrual(prisma: PrismaClient, scope: { organizationId: string; branchId: string }, company: { id: string; timezone: string; isDefault: boolean }, today?: string): Promise<{ grants: number; reconciledGrants: number; waitingForPriorYear: number }>;
