import { Suspense } from "react";
import { RecommendPage } from "@/features/pages";

export default function Page() {
  return (
    <Suspense>
      <RecommendPage />
    </Suspense>
  );
}
