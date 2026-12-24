import { IndexStrip } from "@/components/IndexStrip";
import { Movers } from "@/components/Movers";
import { News } from "@/components/News";
import { Watchlist } from "@/components/Watchlist";

export default function Home() {
  return (
    <div className="space-y-6">
      <IndexStrip />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Watchlist />
          <Movers />
        </div>
        <News query="stock market" title="Market news" />
      </div>
    </div>
  );
}
