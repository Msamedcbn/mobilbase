import { Suspense } from "react";
import { Team } from "@/components/studio/team";

export default function Page() {
  return (
    <Suspense>
      <Team />
    </Suspense>
  );
}
