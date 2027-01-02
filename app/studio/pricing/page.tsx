import { Suspense } from "react";
import { PricingPage } from "@/components/studio/pricing";

export default function Page() {
  return (
    <Suspense>
      <PricingPage />
    </Suspense>
  );
}
