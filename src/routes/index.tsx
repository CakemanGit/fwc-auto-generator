import { createFileRoute } from "@tanstack/react-router";
import { Generator } from "@/components/fwc/generator";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <Generator />;
}
