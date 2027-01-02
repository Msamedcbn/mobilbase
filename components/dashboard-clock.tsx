"use client";

import { useEffect, useState } from "react";

const time = () => new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

/** Sunucu ile tarayıcı saati uyuşmasın diye saat ancak tarayıcıda yazılır. */
export function DashboardClock() {
  const [now, setNow] = useState("");
  useEffect(() => {
    setNow(time());
    const id = setInterval(() => setNow(time()), 10_000);
    return () => clearInterval(id);
  }, []);
  return <span className="tabular-nums">{now}</span>;
}
