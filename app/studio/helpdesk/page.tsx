import { Suspense } from "react";
import { Helpdesk } from "@/components/studio/helpdesk";

export default function Page() {
  return (
    <Suspense>
      <Helpdesk />
    </Suspense>
  );
}
