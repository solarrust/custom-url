import { Fox } from "@/components/Fox";

export default function Loading() {
  return (
    <main className="grid place-items-center p-6" aria-busy="true">
      <div className="grid justify-items-center gap-4">
        <Fox size={72} className="motion-safe:animate-pulse" />
        <p className="text-base-content/70">Loading…</p>
      </div>
    </main>
  );
}
