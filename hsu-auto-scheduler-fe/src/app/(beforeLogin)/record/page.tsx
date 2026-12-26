import { Suspense } from "react";
import { RecordPage } from "@/features/pages";

export default function Page() {
  return (
    <Suspense>
      <RecordPage />
    </Suspense>
  );
}
