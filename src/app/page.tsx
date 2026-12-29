import { clinic, doctorFixtures, syntheticPatients } from "../clinic";
import { PatientChat } from "../components/patient-chat";

export default function Home() {
  return <main className="reception">
    <header className="site-header">
      <div className="identity">
        <span className="clinic-mark" aria-hidden="true">✳</span>
        <div><h1>{clinic.name}</h1><p>CURA reception by Foretyx</p></div>
      </div>
      <p className="timezone">Clinic time <strong>IST</strong></p>
    </header>
    <div className="staging-notice"><strong>Staging</strong><span>Never submit real patient information. Use fictional details only.</span></div>
    <div className="reception-grid">
      <PatientChat />
      <aside className="clinic-panel" aria-label="Clinic and test details">
        <section><h2>Clinic details</h2><p>{clinic.hours}</p><p>{clinic.location}</p></section>
        <section>
          <h2>Care team</h2>
          <ul className="doctor-list">
            {doctorFixtures.map((doctor) => <li key={doctor.id}>
              <div><strong>{doctor.name}</strong><span>{doctor.specialty}</span></div><span className="fee">₹{doctor.fee}</span>
            </li>)}
          </ul>
        </section>
        <section className="test-profile">
          <h2>Sample patient</h2><p>{syntheticPatients[0].name}</p><code>{syntheticPatients[0].phone}</code>
        </section>
      </aside>
    </div>
  </main>;
}
