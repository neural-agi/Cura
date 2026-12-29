// ReUI Timeline Basic, rendered as a static semantic audit history.
import type { ComponentProps } from "react";

export function Timeline(props: ComponentProps<"ol">) {
  return <ol data-slot="timeline" className="audit-timeline" {...props} />;
}
export function TimelineItem(props: ComponentProps<"li">) {
  return <li data-slot="timeline-item" className="audit-item" {...props} />;
}
export function TimelineHeader(props: ComponentProps<"div">) {
  return <div data-slot="timeline-header" className="audit-header" {...props} />;
}
export function TimelineDate(props: ComponentProps<"time">) {
  return <time data-slot="timeline-date" {...props} />;
}
export function TimelineTitle(props: ComponentProps<"strong">) {
  return <strong data-slot="timeline-title" {...props} />;
}
export function TimelineIndicator() {
  return <span data-slot="timeline-indicator" className="audit-indicator" aria-hidden="true" />;
}
export function TimelineSeparator() {
  return <span data-slot="timeline-separator" className="audit-separator" aria-hidden="true" />;
}
export function TimelineContent(props: ComponentProps<"p">) {
  return <p data-slot="timeline-content" className="audit-content" {...props} />;
}
