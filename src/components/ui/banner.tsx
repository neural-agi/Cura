// Kibo UI Banner reduced to its persistent icon and title slots.
import { ShieldAlert } from "lucide-react";

export function StagingBanner() {
  return <aside className="staging-notice" aria-label="Staging notice">
    <ShieldAlert size={20} aria-hidden="true" />
    <p><strong>Staging · Synthetic data only</strong><span>Never submit real patient information.</span></p>
  </aside>;
}
