import type { Metadata } from "next";
import DashboardShell from "@/components/DashboardShell";
import T from "@/components/T";
import { DashboardHeading } from "@/app/dashboard/parts";
import ManageBoard from "./ManageBoard";

export const metadata: Metadata = { title: "Post to the board | BasketID" };

export default function ManageBoardPage() {
  return (
    <DashboardShell width="wide">
      <DashboardHeading
        kicker={<T en="News and opportunities" sw="Habari na fursa" />}
        title={<T en="Post to the board" sw="Chapisha kwenye ubao" />}
      >
        <T
          en="Share news, highlights, opportunities and important notices with every athlete."
          sw="Shiriki habari, vivutio, fursa na matangazo muhimu na kila mwanamichezo."
        />
      </DashboardHeading>
      <ManageBoard />
    </DashboardShell>
  );
}
