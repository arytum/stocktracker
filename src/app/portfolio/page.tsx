import type { Metadata } from "next";
import { Suspense } from "react";
import { PortfolioView } from "@/components/PortfolioView";

export const metadata: Metadata = { title: "Portfolio" };

export default function PortfolioPage() {
  return (
    <Suspense fallback={null}>
      <PortfolioView />
    </Suspense>
  );
}
