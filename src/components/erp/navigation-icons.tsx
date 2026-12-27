import { BookOpen, Building2, CalendarDays, CalendarOff, GitBranch, LayoutDashboard, ListChecks, Receipt, Repeat2, Settings2, ShieldCheck, UsersRound, Wallet } from "lucide-react";

const icons = { dashboard: LayoutDashboard, people: UsersRound, calendar: CalendarDays, leave: CalendarOff, settings: Settings2, finance: Wallet, journal: BookOpen, repeat: Repeat2, mapping: GitBranch, jobs: ListChecks, receipt: Receipt, company: Building2, shield: ShieldCheck };
export function NavigationIcon({ name, className }: { name: string; className?: string }) {
  const Icon = icons[name as keyof typeof icons] ?? LayoutDashboard;
  return <Icon className={className} aria-hidden="true" />;
}
