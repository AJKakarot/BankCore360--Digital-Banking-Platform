"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DocumentsRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/customer/apply");
  }, [router]);

  return (
    <div className="bg-[#141414] text-neutral-400 min-h-[60vh] flex items-center justify-center text-xs">
      Redirecting to Loan Application with Document Upload...
    </div>
  );
}
