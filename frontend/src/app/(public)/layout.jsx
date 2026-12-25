import SiteHeader from "../../components/site/site-header";
import SiteFooter from "../../components/site/site-footer";

export default function PublicLayout({ children }) {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
