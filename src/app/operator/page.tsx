import { notFound } from "next/navigation";
import { OperatorView } from "../../components/operator-view";
import { operatorEnabled } from "../../server/operator";

export const dynamic = "force-dynamic";

export default function OperatorPage() {
  if (!operatorEnabled()) notFound();
  return <main className="reception operator-view">
    <header className="site-header"><div className="identity"><span className="clinic-mark" aria-hidden="true">✳</span><div>
      <h1>Paperfern test operator</h1><p>CURA reception by Foretyx</p>
    </div></div></header>
    <p className="staging-notice">Staging only. Never submit real patient information.</p>
    <OperatorView />
  </main>;
}
