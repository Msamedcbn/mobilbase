import { Suspense } from "react";
import { FirmPage } from "@/components/studio/firm-page";

export default function Page({ params }: { params: { id: string } }) {
  return (
    <Suspense>
      <FirmPage id={params.id} />
    </Suspense>
  );
}
