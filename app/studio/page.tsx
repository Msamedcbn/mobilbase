import { redirect } from "next/navigation";
import { Overview } from "@/components/studio/overview";

/** Eski tek sayfalık panelin `?tab=` bağlantıları yeni karşılığına gider. */
const OLD_TABS: Record<string, string> = {
  portfolio: "/studio/portfolio",
  helpdesk: "/studio/helpdesk",
  infrastructure: "/studio/logs",
  billing: "/studio/billing",
  pricing: "/studio/pricing",
  marketing: "/studio/marketing",
  logs: "/studio/logs",
};

export default function StudioHomePage({ searchParams }: { searchParams: { tab?: string } }) {
  const target = searchParams.tab ? OLD_TABS[searchParams.tab] : undefined;
  if (target) redirect(target);
  return <Overview />;
}
