import type { Metadata } from "next";
import "./globals.css";
import "./refresh.css";
import "./toolkit.css";
import "./daily.css";
export const metadata: Metadata = {
  title: {
    default: "Foundry — Find clients with website audits",
    template: "%s · Foundry",
  },
  description:
    "Find businesses you can help, audit their websites and turn real findings into personal pitches. Built for freelancers and agencies.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f%5B%5D=satoshi@1,2&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
