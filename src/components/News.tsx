"use client";

import { useNews } from "@/lib/hooks";
import { timeAgo } from "@/lib/format";
import { ErrorNote, Panel, Skeleton } from "./ui";

export function News({ query, title = "News" }: { query: string; title?: string }) {
  const { data, error } = useNews(query);
  return (
    <Panel title={title}>
      {error && !data ? (
        <ErrorNote>News is unavailable right now.</ErrorNote>
      ) : data && data.length === 0 ? (
        <ErrorNote>No recent stories.</ErrorNote>
      ) : (
        <ul>
          {(data ?? Array.from({ length: 6 }, () => null)).map((n, i) => (
            <li key={n?.id ?? i} className="border-t border-line/70 first:border-t-0">
              {n ? (
                <a
                  href={n.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex gap-3 px-4 py-3 hover:bg-raised/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-3 text-sm font-medium leading-snug text-ink">{n.title}</p>
                    <p className="mt-1.5 text-xs text-faint">
                      {n.publisher} · {timeAgo(n.time)}
                    </p>
                  </div>
                  {n.thumbnail && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={n.thumbnail}
                      alt=""
                      loading="lazy"
                      className="size-16 shrink-0 rounded-lg bg-raised object-cover"
                    />
                  )}
                </a>
              ) : (
                <div className="space-y-2 px-4 py-3">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
