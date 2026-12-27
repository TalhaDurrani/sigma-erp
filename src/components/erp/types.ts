import type { NavItem } from "@/lib/navigation";

export type Workspace = {
  organization: { id: string; name: string };
  user: { id: string; name: string; email: string; role: string };
  companies: { id: string; name: string; code: string; functionalCurrency: string; locale: string; timezone: string; branches: { id: string; name: string; isHeadOffice: boolean }[]; books: { id: string; name: string; isPrimary: boolean }[] }[];
  companyId: string; branchId: string; bookId: string | null; navigation: NavItem[];
};
export type NavigationPreferences = { version: 1; collapsed: boolean; favorites: string[]; recent: string[] };
