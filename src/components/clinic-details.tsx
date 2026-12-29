import { CalendarClock, MapPin } from "lucide-react";
import { clinic, syntheticPatients } from "@/clinic";

export function ClinicDetails() {
  return <div className="clinic-details">
    <div className="clinic-detail"><CalendarClock size={17} aria-hidden="true" /><div><strong>Opening hours</strong><p>{clinic.hours}</p></div></div>
    <div className="clinic-detail"><MapPin size={17} aria-hidden="true" /><div><strong>Fictional location</strong><p>{clinic.location}</p></div></div>
    <div className="sample-patient"><strong>Sample patient</strong><p>{syntheticPatients[0].name} <code>{syntheticPatients[0].phone}</code></p></div>
  </div>;
}
