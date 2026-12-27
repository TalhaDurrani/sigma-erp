"use client";
import { Select } from "@/components/ui/select";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <label className="erp-theme-selector" data-theme-switcher>
      <Sun className="h-4 w-4 dark:hidden" aria-hidden="true"/>
      <Moon className="hidden h-4 w-4 dark:block" aria-hidden="true"/>
      <span className="sr-only">Appearance</span>
      <Select aria-label="Appearance" value={theme ?? "system"} onChange={event => setTheme(event.target.value)}>
        <option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option>
      </Select>
    </label>
  );
}
