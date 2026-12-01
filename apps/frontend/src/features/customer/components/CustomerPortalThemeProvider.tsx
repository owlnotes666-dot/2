"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useTheme } from "@/context/ThemeContext";

type CustomerThemeContextValue = { isDark: boolean; toggleTheme: () => void };
const CustomerThemeContext = createContext<CustomerThemeContextValue | null>(null);
const CUSTOMER_THEME_KEY = "customer-portal-theme";

export default function CustomerPortalThemeProvider({ children }: { children: React.ReactNode }) {
  const { theme: agentTheme } = useTheme();
  const [isDark, setIsDark] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem(CUSTOMER_THEME_KEY);
    const initialIsDark = savedTheme === "dark";
    setIsDark(initialIsDark);
    setInitialized(true);
    document.documentElement.classList.toggle("dark", initialIsDark);
    return () => {
      document.documentElement.classList.toggle("dark", agentTheme === "dark");
    };
  }, [agentTheme]);

  useEffect(() => {
    if (!initialized) return;
    window.localStorage.setItem(CUSTOMER_THEME_KEY, isDark ? "dark" : "light");
    document.documentElement.classList.toggle("dark", isDark);
  }, [initialized, isDark]);

  const value = useMemo(() => ({ isDark, toggleTheme: () => setIsDark((current) => !current) }), [isDark]);
  return <CustomerThemeContext.Provider value={value}>{children}</CustomerThemeContext.Provider>;
}

export function useCustomerPortalTheme() {
  const context = useContext(CustomerThemeContext);
  if (!context) throw new Error("useCustomerPortalTheme must be used within CustomerPortalThemeProvider");
  return context;
}
