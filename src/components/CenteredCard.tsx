import type { ReactNode } from "react";
import { Fox } from "./Fox";

export function CenteredCard({
  title,
  description,
  descriptionId,
  children,
}: {
  title: string;
  description: ReactNode;
  /** Lets a field inside the card point at the description with `aria-describedby`. */
  descriptionId?: string;
  children?: ReactNode;
}) {
  return (
    <main className="grid grid-cols-[minmax(0,1fr)] place-items-center p-6">
      <div className="card bg-base-100 border border-base-300 shadow-sm w-full max-w-md">
        <div className="card-body items-center text-center gap-4 py-10">
          <Fox size={88} />
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <div id={descriptionId} className="text-base-content/70 text-balance">
            {description}
          </div>
          {children ? <div className="card-actions mt-2">{children}</div> : null}
        </div>
      </div>
    </main>
  );
}
