"use client";

import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";

/** Shown while the free-tier server wakes up (up to about a minute): explains what is going on instead of an empty page. */
export function WakeSplash() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <section className="wake-splash" role="status" aria-live="polite">
    <BrandLogo />
    <h2>Сервер оянып жатыр</h2>
    <p>Тегін тарифте сервер біраз уақыт қолданылмаса ұйықтап қалады. Бірінші ашылу бір минутқа дейін созылуы мүмкін, бет өзі қайталайды.</p>
    <div className="wake-bar" aria-hidden="true"><span/></div>
    <small>{seconds} с өтті · деректеріңіз сақталған, жоғалмайды</small>
  </section>;
}
