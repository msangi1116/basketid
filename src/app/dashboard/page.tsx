"use client";

import DashboardShell from "@/components/DashboardShell";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import { useAccount } from "@/components/AccountNav";
import T from "@/components/T";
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
          <T en="Loading your dashboard…" sw="Inapakia dashibodi yako…" />
        </p>
      ) : !signedIn ? (
        <SectionCard title={<T en="Sign in first" sw="Ingia kwanza" />}>
          <p className="mb-4 text-steel">
            <T en="Your dashboard shows your own record, team or league." sw="Dashibodi yako inaonyesha rekodi, timu au ligi yako mwenyewe." />
          </p>
          <Button href="/auth">
            <T en="Sign in" sw="Ingia" />
          </Button>
        </SectionCard>
      ) : role === "player" ? (
        <PlayerDashboard />
      ) : role === "team_manager" ? (
        <ManagerDashboard />
      ) : role === "league_admin" ? (
        <AdminDashboard />
      ) : (
        <SectionCard title={<T en="No role yet" sw="Bado huna nafasi" />}>
          <p className="text-steel">
            <T en="Your account role could not be read. Refresh the page in a moment." sw="Nafasi ya akaunti yako haikusomeka. Pakia upya ukurasa baada ya muda mfupi." />
          </p>
        </SectionCard>
      )}
    </DashboardShell>
  );
}
