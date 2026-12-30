import type { Metadata } from "next";
import { Suspense } from "react";
import { PaperView } from "@/components/PaperView";

export const metadata: Metadata = { title: "Paper Trading" };

export default function PaperPage() {
  return (
    <Suspense fallback={null}>
      <PaperView />
    </Suspense>
  );
}
