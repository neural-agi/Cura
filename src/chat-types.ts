export type ChatDraft = {
  action: "book" | "cancel" | "reschedule" | "lookup";
  fields: Record<string, string>;
};

export type BookingCard = {
  reference: string;
  doctor: string;
  date: string;
  time: string;
  status: "booked" | "cancelled";
};

export type ChatMetadata = {
  proposal?: {
    id: string;
    action: "book" | "cancel" | "reschedule";
    doctor: string;
    date: string;
    time: string;
  };
  booking?: BookingCard;
  availability?: { doctorId: string; date: string; slots: string[] };
  handover?: "requested";
};
