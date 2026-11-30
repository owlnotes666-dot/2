"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api/client";

export default function SupportRouteGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("/support/me")
      .then(() => { if (active) setReady(true); })
      .catch(async (error) => {
        if (!active) return;
        if (error?.status === 401) {
          router.replace("/signin");
          return;
        }
        try {
          await apiRequest("/customer/me");
          router.replace("/portal");
        } catch {
          router.replace("/signin");
        }
      });
    return () => { active = false; };
  }, [router]);

  if (!ready) return <div className="flex min-h-[60vh] items-center justify-center text-sm text-gray-500">Checking your workspace…</div>;
  return <>{children}</>;
}
