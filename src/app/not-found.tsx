import Link from "next/link";
import { CenteredCard } from "@/components/CenteredCard";

export default function NotFound() {
  return (
    <CenteredCard
      title="Link not found"
      description="This short link doesn’t exist or was deleted."
    >
      <Link href="/" className="btn btn-primary">
        Go to the home page
      </Link>
    </CenteredCard>
  );
}
