import { Suspense } from "react";
import { Billing } from "@/components/studio/billing";

export default function Page() {
  return (
    <Suspense>
      <Billing />
    </Suspense>
  );
}
