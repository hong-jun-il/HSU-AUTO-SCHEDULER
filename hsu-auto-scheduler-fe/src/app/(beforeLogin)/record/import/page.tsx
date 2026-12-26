import { Suspense } from "react";
import { ImportPage } from "@/features/pages";

export default function Page() {
  return (
    <Suspense>
      <ImportPage />
    </Suspense>
  );
}
