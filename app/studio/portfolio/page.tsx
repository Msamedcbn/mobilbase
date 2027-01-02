import { Suspense } from "react";
import { FirmList } from "@/components/studio/firm-list";

export default function Page() {
  return (
    <Suspense>
      <FirmList />
    </Suspense>
  );
}
