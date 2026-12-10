import { appName } from "@/lib/app-config";

export function GET() {
  return Response.json(
    {
      name: `${appName} Doctor`,
      short_name: `${appName} Doctor`,
      description: `Mobile appointments and patient care workspace for ${appName} doctors.`,
      start_url: "/doctor",
      scope: "/",
      display: "standalone",
      background_color: "#f8fafc",
      theme_color: "#047857",
      icons: [
        {
          src: "/doctor-app-icon.svg",
          sizes: "any",
          type: "image/svg+xml",
          purpose: "any",
        },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
