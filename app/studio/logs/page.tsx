import { Suspense } from "react";
import { Logs } from "@/components/studio/logs";

export default function Page() {
  return (
    <Suspense>
      <Logs />
    </Suspense>
  );
}
