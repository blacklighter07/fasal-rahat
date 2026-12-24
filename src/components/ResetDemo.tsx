"use client";

import { resetDemo } from "@/app/actions";

export function ResetDemo() {
  return (
    <form action={resetDemo} onSubmit={(e) => { if (!confirm("डेमो के सभी बदलाव मिट जाएँगे, दूसरे लोगों के भी। शुरू से भरें?")) e.preventDefault(); }}>
      <p>यह डेमो है। सभी नाम, नंबर और प्रकरण काल्पनिक हैं।</p>
      <button className="quiet">डेमो डेटा शुरू से भरें</button>
    </form>
  );
}
