"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { startSync } from "./sync";

/** 로그인한 학생의 시간표를 서버와 맞춘다. 화면에는 아무것도 그리지 않는다 */
export default function AccountSync() {
  const client = useQueryClient();
  useEffect(() => startSync(client), [client]);
  return null;
}
