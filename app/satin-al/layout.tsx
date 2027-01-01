import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Satın Al | VibeGSM",
  description: "VibeGSM paketini doğrudan satın alın.",
  robots: { index: false, follow: true },
};

export default function SatinAlLayout({ children }: { children: React.ReactNode }) {
  return children;
}
