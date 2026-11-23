"use client";

import DashboardShell from "@/components/DashboardShell";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import { useAccount } from "@/components/AccountNav";
import PlayerDashboard from "./PlayerDashboard";
import ManagerDashboard from "./ManagerDashboard";
import AdminDashboard from "./AdminDashboard";

// One address for every role; the version shown depends on the signed-in user's role.
// This only picks what to show. The database rules decide what each role may really read.
export default function DashboardPage() {
  const { loading, signedIn, role } = useAccount();

  return (
    <DashboardShell width="wide">
      {loading ? (
        <p role="status" className="text-steel">
          Loading your dashboard…
        </p>
      ) : !signedIn ? (
        <SectionCard title="Sign in first">
          <p className="mb-4 text-steel">Your dashboard shows your own record, team or league.</p>
          <Button href="/auth">Sign in</Button>
        </SectionCard>
      ) : role === "player" ? (
        <PlayerDashboard />
      ) : role === "team_manager" ? (
        <ManagerDashboard />
      ) : role === "league_admin" ? (
        <AdminDashboard />
      ) : (
        <SectionCard title="No role yet">
          <p className="text-steel">Your account role could not be read. Refresh the page in a moment.</p>
        </SectionCard>
      )}
    </DashboardShell>
  );
}
