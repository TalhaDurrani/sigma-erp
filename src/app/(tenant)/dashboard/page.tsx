"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { 
  Building2, 
  Users, 
  MapPin, 
  LogOut, 
  ChevronDown,
  LayoutDashboard,
  Box,
  Receipt,
  Calculator,
  UserCircle
} from "lucide-react";

interface Branch {
  id: string;
  name: string;
  location: string | null;
  isHeadOffice: boolean;
}

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  branchId: string | null;
}

interface OrgInfo {
  id: string;
  name: string;
  subdomain: string;
  currency: string;
  activeModules: string[];
  maxBranches: number;
}

export default function TenantDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [org, setOrg] = useState<OrgInfo | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [currentBranch, setCurrentBranch] = useState<Branch | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch dashboard data
    Promise.all([
      fetch("/api/tenant/me").then(r => r.json()),
      fetch("/api/tenant/org").then(r => r.json()),
      fetch("/api/tenant/branches").then(r => r.json()),
    ]).then(([userData, orgData, branchesData]) => {
      setUser(userData.user);
      setOrg(orgData.org);
      setBranches(branchesData.branches);
      
      // Set current branch from user preference or head office
      const userBranch = branchesData.branches.find((b: Branch) => b.id === userData.user.branchId);
      const headOffice = branchesData.branches.find((b: Branch) => b.isHeadOffice);
      setCurrentBranch(userBranch || headOffice || branchesData.branches[0] || null);
      
      setLoading(false);
    }).catch(() => {
      router.push("/login");
    });
  }, [router]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  const handleBranchSwitch = async (branchId: string) => {
    await fetch("/api/tenant/switch-branch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branchId }),
    });
    const newBranch = branches.find(b => b.id === branchId);
    setCurrentBranch(newBranch || null);
    router.refresh();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse flex space-x-4">
          <div className="h-12 w-12 rounded-full bg-zinc-200 dark:bg-zinc-800"></div>
          <div className="space-y-4">
            <div className="h-4 w-48 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
            <div className="h-4 w-32 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  const modules = [
    { id: "hr", name: "HR & Employees", icon: UserCircle, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-900/20" },
    { id: "assets", name: "Assets", icon: Box, color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-900/20" },
    { id: "expenses", name: "Expenses", icon: Receipt, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-900/20" },
    { id: "accounting", name: "Accounting", icon: Calculator, color: "text-emerald-500", bg: "bg-emerald-50 dark:bg-emerald-900/20" },
  ];

  const activeModulesList = org?.activeModules || [];

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      {/* Header */}
      <header className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
                  {org?.name || "Organization"}
                </h1>
                <p className="text-xs text-zinc-500">{org?.subdomain}.sigma-erp.com</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* Branch Switcher */}
              {branches.length > 1 && (
                <div className="relative group">
                  <button className="flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors">
                    <MapPin className="w-4 h-4" />
                    {currentBranch?.name || "Select Branch"}
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
                    <div className="py-2">
                      <p className="px-4 py-2 text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                        Switch Branch
                      </p>
                      {branches.map((branch) => (
                        <button
                          key={branch.id}
                          onClick={() => handleBranchSwitch(branch.id)}
                          className={`w-full px-4 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center justify-between ${
                            currentBranch?.id === branch.id ? "bg-zinc-50 dark:bg-zinc-800/50 text-indigo-600 dark:text-indigo-400" : "text-zinc-700 dark:text-zinc-300"
                          }`}
                        >
                          <span>{branch.name}</span>
                          {branch.isHeadOffice && (
                            <span className="text-xs bg-zinc-200 dark:bg-zinc-700 px-2 py-0.5 rounded text-zinc-600 dark:text-zinc-400">
                              HQ
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* User Menu */}
              <div className="flex items-center gap-3">
                <div className="text-right hidden sm:block">
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-50">{user?.name}</p>
                  <p className="text-xs text-zinc-500">{user?.role}</p>
                </div>
                <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold text-sm">
                  {user?.name?.charAt(0).toUpperCase()}
                </div>
                <Button variant="ghost" size="icon" onClick={handleLogout} className="text-zinc-500 hover:text-red-600">
                  <LogOut className="w-5 h-5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Dashboard</h2>
          <p className="text-zinc-500 mt-1">
            Current Branch: <span className="font-medium text-zinc-900 dark:text-zinc-50">{currentBranch?.name}</span>
            {currentBranch?.location && ` • ${currentBranch.location}`}
          </p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white dark:bg-zinc-900 rounded-xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
                <Users className="w-6 h-6 text-blue-500" />
              </div>
              <div>
                <p className="text-sm text-zinc-500">Total Employees</p>
                <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">-</p>
              </div>
            </div>
          </div>
          <div className="bg-white dark:bg-zinc-900 rounded-xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-purple-50 dark:bg-purple-900/20 flex items-center justify-center">
                <Box className="w-6 h-6 text-purple-500" />
              </div>
              <div>
                <p className="text-sm text-zinc-500">Active Assets</p>
                <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">-</p>
              </div>
            </div>
          </div>
          <div className="bg-white dark:bg-zinc-900 rounded-xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center">
                <Receipt className="w-6 h-6 text-amber-500" />
              </div>
              <div>
                <p className="text-sm text-zinc-500">Pending Expenses</p>
                <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">-</p>
              </div>
            </div>
          </div>
        </div>

        {/* Modules Grid */}
        <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 mb-4">Modules</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {modules.map((module) => {
            const isActive = activeModulesList.includes(module.id);
            return (
              <div
                key={module.id}
                className={`relative group rounded-xl p-6 border transition-all cursor-pointer ${
                  isActive
                    ? "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 shadow-sm hover:shadow-md"
                    : "bg-zinc-100 dark:bg-zinc-800/50 border-transparent opacity-60"
                }`}
              >
                <div className={`w-12 h-12 rounded-lg ${module.bg} flex items-center justify-center mb-4`}>
                  <module.icon className={`w-6 h-6 ${module.color}`} />
                </div>
                <h4 className="font-semibold text-zinc-900 dark:text-zinc-50">{module.name}</h4>
                <p className="text-sm text-zinc-500 mt-1">
                  {isActive ? "Click to open" : "Module not activated"}
                </p>
                {!isActive && (
                  <div className="absolute inset-0 flex items-center justify-center bg-zinc-100/80 dark:bg-zinc-900/80 rounded-xl">
                    <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">Inactive</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Branch Info */}
        <div className="mt-8 bg-white dark:bg-zinc-900 rounded-xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Branches</h3>
            <span className="text-sm text-zinc-500">
              {branches.length} of {org?.maxBranches} allowed
            </span>
          </div>
          <div className="space-y-3">
            {branches.map((branch) => (
              <div
                key={branch.id}
                className={`flex items-center justify-between p-4 rounded-lg border ${
                  currentBranch?.id === branch.id
                    ? "border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-900/10"
                    : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <MapPin className="w-5 h-5 text-zinc-400" />
                  <div>
                    <p className="font-medium text-zinc-900 dark:text-zinc-50">{branch.name}</p>
                    {branch.location && (
                      <p className="text-sm text-zinc-500">{branch.location}</p>
                    )}
                  </div>
                </div>
                {branch.isHeadOffice && (
                  <span className="text-xs bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 px-2 py-1 rounded font-medium">
                    Head Office
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
