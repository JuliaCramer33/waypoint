"use client";

import { createContext, useContext } from "react";
import type { CrewMember } from "@/lib/crew";

const Ctx = createContext<CrewMember | null>(null);

export function MemberProvider({ member, children }: { member: CrewMember; children: React.ReactNode }) {
  return <Ctx.Provider value={member}>{children}</Ctx.Provider>;
}

export function useMember(): CrewMember {
  const m = useContext(Ctx);
  if (!m) throw new Error("useMember must be used inside the ship layout");
  return m;
}
