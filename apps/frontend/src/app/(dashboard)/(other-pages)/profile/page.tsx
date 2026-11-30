import { Metadata } from "next";

import ProfilePageClient from "@/features/profile/components/ProfilePageClient";


export const metadata: Metadata = {
  title: "Profile | AI Customer Support",
  description: "Profile",
};

export default function Profile() {
  return <ProfilePageClient />;
}
