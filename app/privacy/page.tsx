import type { Metadata } from "next";
import Privacy from "@/components/Privacy";

export const metadata: Metadata = { title: "Privacy · Raccord" };

export default function Page() {
  return <Privacy />;
}
