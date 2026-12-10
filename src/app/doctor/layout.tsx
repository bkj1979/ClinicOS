import type { Metadata } from "next";
import { appName } from "@/lib/app-config";

export const metadata: Metadata = {
  manifest: "/doctor.webmanifest",
  title: `Doctor Mobile | ${appName}`,
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    title: `${appName} Doctor`,
    statusBarStyle: "default",
  },
};

export default function DoctorMobileLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
