"use client";

import Link from "next/link";
import { useStudio } from "@/components/studio/context";
import { SECTIONS } from "@/components/studio/shell";
import { PageHead } from "@/components/studio/ui";

/** Telefonda alt menüye sığmayan bölümler. */
export default function StudioMorePage() {
  const { isOwner, me } = useStudio();
  return (
    <>
      <PageHead title="Diğer" sub={me?.fullName} />
      <section className="st-sheet">
        {SECTIONS.slice(4)
          .filter((s) => isOwner || !s.ownerOnly)
          .map((s) => (
            <Link key={s.href} href={s.href} className="st-line st-strong">
              <span>{s.label}</span>
            </Link>
          ))}
      </section>
    </>
  );
}
