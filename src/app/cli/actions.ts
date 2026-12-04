"use server";

import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { resolveDeviceAuthorization } from "@/lib/cli-auth";

export async function decideCliLogin(formData: FormData) {
  const code = String(formData.get("code") ?? "");
  const approve = formData.get("decision") === "approve";

  const viewer = await getViewer();
  if (viewer.status !== "owner") {
    redirect(`/cli?code=${encodeURIComponent(code)}`);
  }

  const resolved = await resolveDeviceAuthorization(
    code,
    approve ? { approve: true, email: viewer.email } : { approve: false },
  );

  redirect(resolved ? `/cli?result=${approve ? "approved" : "denied"}` : "/cli?result=expired");
}
