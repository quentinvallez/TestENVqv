import { getT } from "@/lib/i18n/server";
import { Tabs } from "./ui";

/** The client back office (Unbird team only): clients and workspace requests share one menu entry. */
export async function PlatformTabs({ active }: { active: "clients" | "requests" }) {
  const t = await getT();
  return (
    <Tabs
      active={active}
      tabs={[
        { id: "clients", label: t("Clients"), href: "/platform" },
        { id: "requests", label: t("Workspace requests"), href: "/signups" },
      ]}
    />
  );
}
