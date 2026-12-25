import type { Metadata } from "next";
import { Suspense } from "react";
import { QuoteView } from "@/components/QuoteView";

export async function generateMetadata({ params }: PageProps<"/quote/[symbol]">): Promise<Metadata> {
  const { symbol } = await params;
  return { title: decodeURIComponent(symbol).toUpperCase() };
}

export default function QuotePage({ params }: PageProps<"/quote/[symbol]">) {
  return (
    <Suspense fallback={null}>
      <QuoteView params={params} />
    </Suspense>
  );
}
