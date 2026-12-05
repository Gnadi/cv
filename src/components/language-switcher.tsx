import Link from "next/link";

import { Button } from "@/components/ui/button";
import { LANGUAGE_LABELS, pathFor, type Language } from "@/lib/i18n";

/**
 * A real link rather than a state toggle, so each language has a shareable,
 * crawlable URL.
 */
export function LanguageSwitcher({ current }: { current: Language }) {
  const other: Language = current === "en" ? "de" : "en";

  return (
    <Button
      variant="outline"
      size="sm"
      className="font-mono text-xs print:hidden"
      asChild
    >
      <Link
        href={pathFor(other)}
        hrefLang={other}
        // The name starts with the visible text so voice-control users can
        // say what they see ("click DE"), per WCAG 2.5.3 Label in Name.
        aria-label={`${other.toUpperCase()}: Switch to ${LANGUAGE_LABELS[other]}`}
      >
        {other.toUpperCase()}
      </Link>
    </Button>
  );
}
