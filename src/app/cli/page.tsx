import type { Metadata } from "next";
import { Check, LogIn, X } from "lucide-react";
import { AccessDenied } from "@/components/AccessDenied";
import { CenteredCard } from "@/components/CenteredCard";
import { getViewer } from "@/lib/auth";
import { findPendingAuthorization, formatUserCode, normalizeUserCode, USER_CODE_LENGTH } from "@/lib/cli-auth";
import { decideCliLogin } from "./actions";

export const metadata: Metadata = { title: "Connect the CLI · Short URL" };

const RESULTS = {
  approved: {
    title: "You’re all set",
    description: "The CLI is connected. Go back to your terminal.",
  },
  denied: {
    title: "Request denied",
    description: "The CLI didn’t get access. You can close this tab.",
  },
  expired: {
    title: "Code expired",
    description: "This code is no longer valid. Run surl login again.",
  },
} as const;

function timeAgo(date: Date): string {
  const minutes = Math.round((Date.now() - date.getTime()) / 60_000);
  return minutes < 1 ? "just now" : `${minutes} min ago`;
}

/** `QNMPPLRH` → `Q N M P, P L R H`: screen readers spell the code instead of reading words. */
const spellOut = (code: string) => `${code.slice(0, 4).split("").join(" ")}, ${code.slice(4).split("").join(" ")}`;

function CodeForm({ defaultValue, errorId }: { defaultValue?: string; errorId?: string }) {
  return (
    <form action="/cli" className="grid gap-3 w-full max-w-xs">
      <label htmlFor="code" className="sr-only">
        Code from the terminal
      </label>
      <input
        id="code"
        name="code"
        required
        autoFocus
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="BCDF-GHJK"
        defaultValue={defaultValue}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        className={`input w-full text-center font-mono text-lg tracking-widest uppercase ${errorId ? "input-error" : ""}`}
      />
      <button type="submit" className="btn btn-primary">
        Continue
      </button>
    </form>
  );
}

export default async function CliLoginPage({ searchParams }: PageProps<"/cli">) {
  const { code, result } = await searchParams;
  const typedCode = typeof code === "string" ? code.trim() : "";
  const userCode = normalizeUserCode(typedCode);

  if (typeof result === "string" && result in RESULTS) {
    const { title, description } = RESULTS[result as keyof typeof RESULTS];
    return <CenteredCard title={title} description={description} />;
  }

  const viewer = await getViewer();

  if (viewer.status === "guest") {
    const returnTo = userCode ? `/cli?code=${userCode}` : "/cli";
    return (
      <CenteredCard
        title="Connect the CLI"
        description="Log in to let surl manage your links from the terminal."
      >
        <a href={`/auth/login?returnTo=${encodeURIComponent(returnTo)}`} className="btn btn-primary">
          <LogIn size={18} aria-hidden />
          Log in
        </a>
      </CenteredCard>
    );
  }

  if (viewer.status === "forbidden") {
    return <AccessDenied email={viewer.email} />;
  }

  if (!typedCode) {
    return (
      <CenteredCard title="Connect the CLI" description="Enter the code that surl shows in your terminal.">
        <CodeForm />
      </CenteredCard>
    );
  }

  if (userCode.length !== USER_CODE_LENGTH) {
    return (
      <CenteredCard
        title="Check the code"
        description="Codes have 8 letters, like BCDF-GHJK."
        descriptionId="code-error"
      >
        <CodeForm defaultValue={typedCode} errorId="code-error" />
      </CenteredCard>
    );
  }

  const request = await findPendingAuthorization(userCode);

  if (!request) {
    return (
      <CenteredCard
        title="Code not found"
        description="It has expired or was already used. Check the terminal and try again."
        descriptionId="code-error"
      >
        <CodeForm defaultValue={formatUserCode(userCode)} errorId="code-error" />
      </CenteredCard>
    );
  }

  return (
    <CenteredCard
      title="Connect the CLI?"
      description={
        <div className="grid gap-4">
          <p>Make sure this code matches the one in your terminal.</p>
          <p className="font-mono text-3xl font-semibold tracking-[0.2em] pl-[0.2em] text-base-content">
            <span aria-hidden>{formatUserCode(request.userCode)}</span>
            <span className="sr-only">{spellOut(request.userCode)}</span>
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-left text-sm mx-auto">
            <dt className="text-base-content/70">Requested by</dt>
            <dd className="font-mono break-all">{request.clientName}</dd>
            <dt className="text-base-content/70">When</dt>
            <dd className="break-all">
              {timeAgo(request.createdAt)}
              {request.requestedFrom ? ` from ${request.requestedFrom}` : null}
            </dd>
            <dt className="text-base-content/70">Account</dt>
            <dd className="break-all">{viewer.email}</dd>
          </dl>
          <p className="text-sm text-balance">Didn’t start this login yourself? Press Deny.</p>
        </div>
      }
    >
      <form action={decideCliLogin} className="flex flex-wrap justify-center gap-2">
        <input type="hidden" name="code" value={request.userCode} />
        <button type="submit" name="decision" value="deny" className="btn btn-ghost">
          <X size={18} aria-hidden />
          Deny
        </button>
        <button type="submit" name="decision" value="approve" className="btn btn-primary">
          <Check size={18} aria-hidden />
          Allow access
        </button>
      </form>
    </CenteredCard>
  );
}
