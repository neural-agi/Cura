import { clinic } from "./clinic";

const isoInClinic = new Intl.DateTimeFormat("en-CA", {
  timeZone: clinic.timezone, year: "numeric", month: "2-digit", day: "2-digit",
});
const shortDate = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const fullDate = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const bookingDays = 90;
export const calendarDay = 86_400_000;

export function clinicDay(value = new Date()) {
  return isoInClinic.format(value);
}

export function isoDay(value: string) {
  return new Date(value + "T00:00:00Z");
}

export function addDays(value: string, days: number) {
  return new Date(isoDay(value).getTime() + days * calendarDay).toISOString().slice(0, 10);
}

export function displayAppointmentDate(value: string, now = new Date()) {
  const date = isoDay(value);
  if (!Number.isFinite(date.getTime())) return value;
  const label = (value.slice(0, 4) === clinicDay(now).slice(0, 4) ? shortDate : fullDate).format(date);
  return label.replace(/^(\w+) /, "$1, ");
}
