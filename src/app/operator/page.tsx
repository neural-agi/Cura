import { notFound } from "next/navigation";
import { OperatorView } from "../../components/operator-view";
import { StagingBanner } from "../../components/ui/banner";
import { operatorEnabled } from "../../server/operator";

export const dynamic = "force-dynamic";

export default function OperatorPage() {
  if (!operatorEnabled()) notFound();
  return <main id="main-content" className="reception operator-view">
    <header className="site-header"><div className="identity">
      <h1>Paperfern test operator</h1><p className="product-name">CURA <span>by Foretyx</span></p>
    </div></header>
    <StagingBanner />
    <OperatorView />
  </main>;
}
