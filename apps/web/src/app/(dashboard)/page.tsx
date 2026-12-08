import { Assets } from "@/components/assets-extras";
import { Suspense } from "react";

export default function HomePage() {
  return (
    <Suspense>
      <Assets />
    </Suspense>
  );
}
