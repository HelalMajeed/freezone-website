import { useTranslations } from "@/i18n/hooks";
import { whatsappLink } from "@/site/contact";
import type { Work } from "./works";
import s from "./Works.module.css";

/** A work's name: its product name, or the translated one. */
export function useWorkName(): (w: Work) => string {
  const t = useTranslations("Works");
  return (w) => w.name ?? t(`${w.id}Name`);
}

/** Arrow pointing out of the page (opens in a new tab). */
function Out() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 17 17 7M9 7h8v8" />
    </svg>
  );
}

/**
 * Where a work leads: its public site or code (new tab), or — for the business
 * systems, which have no public page — a WhatsApp chat with the store.
 */
export function WorkLink({ work, className = "", tabIndex }: { work: Work; className?: string; tabIndex?: number }) {
  const t = useTranslations("Works");
  const href = work.href ?? whatsappLink(t("waSystem"));
  return (
    <a className={`${s.link} ${className}`} href={href} target="_blank" rel="noopener noreferrer" tabIndex={tabIndex}>
      {t(work.linkKey)}
      <Out />
    </a>
  );
}
