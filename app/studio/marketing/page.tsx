import { Suspense } from "react";
import { Marketing } from "@/components/studio/marketing";

export default function Page() {
  return (
    <Suspense>
      <Marketing />
    </Suspense>
  );
}
