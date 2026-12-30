export type ChatDraft = {
  action: "book" | "cancel" | "reschedule" | "lookup";
  fields: Record<string, string>;
  misunderstandings?: number;
};

export type VisitSelection = { doctorId?: string; date?: string; time?: string };
export type Availability = { doctorId: string; date: string; slots: string[] };

export type BookingCard = {
  reference: string;
  doctor: string;
  doctorId?: string;
  date: string;
  time: string;
  status: "booked" | "cancelled";
  patientName?: string;
  manageable?: boolean;
};

export type ChatMetadata = {
  proposal?: {
    id: string;
    action: "book" | "cancel" | "reschedule";
    doctor: string;
    doctorId?: string;
    date: string;
    time: string;
    patientName?: string;
  };
  booking?: BookingCard;
  availability?: Availability;
  alternatives?: Availability[];
  scheduling?: VisitSelection & { next?: "doctorId" | "date" | "time"; reset?: true; mode?: "book" | "reschedule" };
  recovery?: "handover" | "latest";
  handover?: "requested";
};
