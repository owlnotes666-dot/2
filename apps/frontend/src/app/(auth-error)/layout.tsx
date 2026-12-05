import PageTransition from "@/shared/components/motion/PageTransition";

export default function FullWidthPageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PageTransition>{children}</PageTransition>;
}
