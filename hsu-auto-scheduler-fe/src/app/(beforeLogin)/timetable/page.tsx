import { Suspense } from "react";
import { TimetablePage } from "@/features/pages";

export default function Page() {
  return (
    <Suspense>
      <TimetablePage />
    </Suspense>
  );
}
