import { Clock3 } from "lucide-react";
import { clinic } from "@/clinic";
import { ClinicMark, PatientChat } from "@/components/patient-chat";
import { StagingBanner } from "@/components/ui/banner";

export default function Home() {
  return <main className="reception">
    <header className="site-header">
      <div className="identity">
        <span className="clinic-mark"><ClinicMark /></span>
        <div><p className="product-name">CURA <span>by Foretyx</span></p><h1>{clinic.name}</h1></div>
      </div>
      <p className="timezone"><Clock3 size={15} aria-hidden="true" /> Clinic time <strong>IST</strong></p>
    </header>
    <StagingBanner />
    <PatientChat />
  </main>;
}
