import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { needsProfileSetup } from "@/domain/profile";
import { settleOverdueAgreements } from "@/lib/agreements";
import { getCurrentUser } from "@/lib/current-user";
import { ensurePointAccount } from "@/lib/point-account";
import { countPendingProposals } from "@/lib/proposals";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await connection();
  // The navigation needs the student. The access check itself is in requireStudent,
  // which the data functions and Server Actions call; a layout cannot protect a page.
  const user = await getCurrentUser();
  // Both need only the student, so they run at the same time. A new student who is sent
  // to /welcome below pays for one count they do not see.
  const [, pending] = await Promise.all([preparePoints(user.id), pendingProposals(user.id)]);
  // F1: a student who has not set up their profile is sent to /welcome first. This is
  // guidance, not access control: a student without a programme sees nothing they may
  // not see. A new student always arrives with a full page load, so the layout runs.
  if (needsProfileSetup(user.programme)) {
    redirect("/welcome");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <DashboardNav user={user} pendingProposals={pending} />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {children}
      </main>
    </div>
  );
}

// F9, NF5: the number at Proposals in the navigation. The layout does not run again when
// the student follows a link, so the number is from the last full render: a page load,
// an action that revalidates, as nearly all do, or a refresh from LiveUpdates on the
// pages that have it, such as /proposals.
// Without the number the navigation still works, so an error only hides it.
async function pendingProposals(userId: string): Promise<number> {
  try {
    return await countPendingProposals(userId);
  } catch (error) {
    console.error("Could not count the pending proposals:", error);
    return 0;
  }
}

// F2: the first time a student reaches the app, the point account is created with
// the starting balance. F13, F14: overdue agreements are settled when they are read.
// A database error must not keep the student out, so it is only logged here. The
// pages that show points prepare them again and show their own error.
async function preparePoints(userId: string) {
  try {
    await ensurePointAccount(userId);
    await settleOverdueAgreements(userId, new Date());
  } catch (error) {
    console.error("Could not prepare the point account:", error);
  }
}
