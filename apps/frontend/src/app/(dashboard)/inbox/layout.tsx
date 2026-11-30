import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Inbox",
  description: "Review, prioritize, and respond to customer support tickets.",
};

export default function InboxLayout({ children }: { children: React.ReactNode }) {
  return children;
}
