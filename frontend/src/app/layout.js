import { Public_Sans, Source_Serif_4 } from "next/font/google";
import { ToastProvider } from "../components/ui/toast";
import WakeBackend from "../components/wake-backend";
import "./globals.css";

const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-public-sans", display: "swap" });
const sourceSerif = Source_Serif_4({ subsets: ["latin"], variable: "--font-source-serif", display: "swap", weight: ["600"] });

export const metadata = {
  title: { default: "CaseRoute", template: "%s · CaseRoute" },
  description: "Describe your legal matter, get matched with a verified lawyer, and follow your case from submission to closure.",
};

export const viewport = { themeColor: "#0F4C45" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${publicSans.variable} ${sourceSerif.variable}`}>
      <body className="min-h-svh bg-page font-sans text-ink antialiased">
        <WakeBackend />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
