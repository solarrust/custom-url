import { AccessDenied } from "@/components/AccessDenied";
import { Dashboard } from "@/components/Dashboard";
import { Landing } from "@/components/Landing";
import { getViewer } from "@/lib/auth";
import { parseSort } from "@/lib/validation";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  // The check runs on the server: guests never receive the list of links.
  const viewer = await getViewer();

  if (viewer.status === "guest") {
    return <Landing />;
  }

  if (viewer.status === "forbidden") {
    return <AccessDenied email={viewer.email} />;
  }

  const { q, sort } = await searchParams;

  return (
    <Dashboard
      viewer={viewer}
      query={typeof q === "string" ? q : ""}
      sort={parseSort(sort)}
    />
  );
}
