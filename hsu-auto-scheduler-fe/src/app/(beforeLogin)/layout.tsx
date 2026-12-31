import { ReactNode } from "react";
import { Toaster } from "@/components/kit/toast";
import AccountSync from "@/features/account/AccountSync";

export default function BeforeLoginLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      {children}
      <AccountSync />
      <Toaster />
    </>
  );
}
