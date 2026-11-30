"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api/client";
import PortalLoading from "@/features/customer/components/PortalLoading";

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

  if (!ready) return <PortalLoading fullScreen message="Preparing your workspace" />;
  return <>{children}</>;
}
