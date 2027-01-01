import { AdminGate } from "@/components/dashboard/AdminGate";
import { AdminThemeScope } from "@/components/dashboard/AdminThemeScope";

// Colours and the Allo font come from the root layout and globals.css, the
// same as the website. `.admin-theme` only adds the dashboard's border rule.
const themeClassNames = "admin-theme";

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className={themeClassNames}>
      <AdminThemeScope classNames={themeClassNames} />
      <AdminGate>{children}</AdminGate>
    </div>
  );
}
