import { APP_NAME, APP_TAGLINE } from "@/lib/config";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 flex flex-col items-center text-center">
        <svg viewBox="0 0 24 24" className="size-11" aria-hidden>
          <rect width="24" height="24" rx="6" fill="var(--color-accent)" />
          <path
            d="M5 15.5 9.5 11l3 3L19 7.5"
            fill="none"
            stroke="#0a0d13"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <h1 className="mt-3 text-xl font-semibold tracking-tight">{APP_NAME}</h1>
        <p className="mt-0.5 text-xs font-medium uppercase tracking-wider text-faint">
          {APP_TAGLINE}
        </p>
      </div>
      {children}
    </main>
  );
}
