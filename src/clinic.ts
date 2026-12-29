export const welcomeMessage = "Welcome to Paperfern Clinic. I can help with appointments, clinic information or reaching a test operator.";

export const clinic = {
  name: "Paperfern Clinic",
  location: "24 Lanternleaf Lane, North Canopy, Solmere",
  hours: "Monday to Saturday, 09:00–18:00 IST",
  timezone: "Asia/Kolkata",
};

export const doctorFixtures = [
  { id: "amara-vale", name: "Dr. Amara Vale", specialty: "General medicine", fee: 650, availability: { days: [1, 3, 5], start: 9 * 60, end: 13 * 60 } },
  { id: "niko-sen", name: "Dr. Niko Sen", specialty: "Dermatology", fee: 900, availability: { days: [2, 4, 6], start: 10 * 60, end: 15 * 60 } },
  { id: "leena-moss", name: "Dr. Leena Moss", specialty: "Paediatrics", fee: 750, availability: { days: [1, 2, 4, 5], start: 13 * 60, end: 17 * 60 } },
];

export const syntheticPatients = [
  { name: "Avery Demo", phone: "+12025550101" },
  { name: "River Sample", phone: "+12025550102" },
  { name: "Morgan Test", phone: "+12025550103" },
];
