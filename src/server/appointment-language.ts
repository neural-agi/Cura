import { addDays, bookingDays, isoDay } from "../appointment-date";
import { dateInput, timeInput } from "./validation";

const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const namedDate = new RegExp("\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(" + months.join("|") + ")(?:\\s+(\\d{4}))?\\b", "gi");
const monthFirst = new RegExp("\\b(" + months.join("|") + ")\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b", "gi");
const relativeDay = new RegExp("\\b(this|next)\\s+(" + weekdays.join("|") + ")\\b", "gi");

export type DateProblem = "invalid_date" | "ambiguous_date" | "past_date" | "booking_window" | "closed_day";
export type DateRequest = { date?: string; through?: string; problem?: DateProblem };

export function dateProblem(date: string, today: string): DateProblem | undefined {
  if (!dateInput.safeParse(date).success) return "invalid_date";
  if (date < today) return "past_date";
  if (date > addDays(today, bookingDays)) return "booking_window";
  if (isoDay(date).getUTCDay() === 0) return "closed_day";
}

export function readAppointmentDate(text: string, today: string): DateRequest {
  const dates = [...text.matchAll(/\b\d{4}-\d{1,2}-\d{1,2}\b/g)].map(([value]) => value);
  const named = [...text.matchAll(namedDate)];
  const monthAscending = [...text.matchAll(monthFirst)].filter((match) =>
    !named.some((value) => match.index >= value.index && match.index < value.index + value[0].length));
  for (const [, day, month, year] of [...named, ...monthAscending.map(([full, month, day, year]) => [full, day, month, year])]) {
    const number = months.indexOf(month.toLowerCase()) + 1;
    dates.push((year ?? today.slice(0, 4)) + "-" + String(number).padStart(2, "0") + "-" + day.padStart(2, "0"));
  }
  if (/\b(?:after|more than|beyond|over)\s+(?:the next\s+)?(?:9[0-9]|[1-9]\d{2,})\s+days?\b/i.test(text)) {
    return { problem: "booking_window" };
  }
  const offset = text.match(/\b(?:in\s+(\d{1,4})\s+days?|(\d{1,4})\s+days?\s+from now)\b/i);
  if (offset) dates.push(addDays(today, Number(offset[1] ?? offset[2])));
  const relative = /\b(day after tomorrow|tomorrow|today|yesterday)\b/gi;
  const offsets: Record<string, number> = { "day after tomorrow": 2, tomorrow: 1, today: 0, yesterday: -1 };
  for (const [value] of text.matchAll(relative)) dates.push(addDays(today, offsets[value.toLowerCase()]));

  const weekday = isoDay(today).getUTCDay();
  const monday = addDays(today, -((weekday + 6) % 7));
  for (const [, week, day] of text.matchAll(relativeDay)) {
    dates.push(addDays(monday, ((weekdays.indexOf(day.toLowerCase()) + 6) % 7) + (week.toLowerCase() === "next" ? 7 : 0)));
  }
  const nextWeek = /\bnext week\b/i.test(text);
  if (/\b\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?\b/.test(text) || dates.length > 1 || (dates.length > 0 && nextWeek)) {
    return { problem: "ambiguous_date" };
  }
  if (nextWeek) return { date: addDays(monday, 7), through: addDays(monday, 13) };
  if (!dates.length) return {};
  if (named.length && dateInput.safeParse(dates[0]).success) {
    const before = text.slice(0, named[0].index).toLowerCase().trim().replace(/,$/, "");
    const stated = weekdays.findIndex((name) => before.endsWith(name));
    if (stated >= 0 && stated !== isoDay(dates[0]).getUTCDay()) return { problem: "ambiguous_date" };
  }
  return { date: dates[0], problem: dateProblem(dates[0], today) };
}

export function readAppointmentTime(text: string) {
  const matches = [...text.matchAll(/\b(?:(\d{1,2}):([0-5]\d)\s*(am|pm)?|(\d{1,2})\s*(am|pm)\b)/gi)];
  const values = matches.map(([, hh, mm, meridiem, bareHour, bareMeridiem]) => {
    const suffix = (meridiem ?? bareMeridiem)?.toLowerCase();
    const hour = Number(hh ?? bareHour);
    if (suffix && (hour < 1 || hour > 12)) return undefined;
    const h24 = suffix ? (hour % 12) + (suffix === "pm" ? 12 : 0) : hour;
    return timeInput.safeParse(String(h24).padStart(2, "0") + ":" + (mm ?? "00")).data;
  });
  const time = values.length === 1 ? values[0] : undefined;
  const after = /\bafter\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/i.test(text);
  return {
    time: after ? undefined : time,
    after: after ? time : undefined,
    invalid: values.length > 1 || (values.length === 1 && !time) || (after && !time),
  };
}
