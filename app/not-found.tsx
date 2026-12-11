import Link from "next/link";
import { DashTop } from "@/components/dashboard-shell";

export default function NotFound() {
  return (
    <div className="ds">
      <a className="ds-skip" href="#main">Skip to content</a>
      <DashTop name="SEO check" tagline="Basic on-page checks" />
      <main id="main" tabIndex={-1} className="ds-main">
        <h1>Page not found</h1>
        <p><Link className="ds-back" href="/">Back to the SEO analyzer</Link></p>
      </main>
    </div>
  );
}
