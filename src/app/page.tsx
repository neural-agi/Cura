import { Clock3 } from "lucide-react";
import { clinic } from "@/clinic";
import { PatientChat } from "@/components/patient-chat";
import { StagingBanner } from "@/components/ui/banner";

export default function Home() {
  return <main id="main-content" className="reception reception-home">
    <header className="site-header">
      <div className="identity">
        <h1>{clinic.name}</h1><p className="product-name">CURA <span>by Foretyx</span></p>
      </div>
      <p className="timezone"><Clock3 size={15} aria-hidden="true" /> Clinic time <strong>IST</strong></p>
    </header>
    <StagingBanner />
    <PatientChat />
  </main>;
}
