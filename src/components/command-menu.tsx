"use client";

import * as React from "react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Button } from "./ui/button";
import { CommandIcon, Printer } from "lucide-react";
import { RESUME_DATA } from "@/data/resume-data";

// The links are read here rather than passed in: the page is a server
// component and React components cannot cross that boundary as props.
const links = RESUME_DATA.contact.social;

const COARSE_POINTER = "(pointer: coarse)";

const subscribeNever = () => () => {};

const subscribeCoarsePointer = (onChange: () => void) => {
  const query = window.matchMedia(COARSE_POINTER);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

export const CommandMenu = () => {
  const [open, setOpen] = React.useState(false);
  // Resolved on the client only — the server has no way to know the
  // platform, so it renders the defaults and React re-renders after hydration.
  const isMac = React.useSyncExternalStore(
    subscribeNever,
    () => /Mac|iPod|iPhone|iPad/.test(navigator.userAgent),
    () => false,
  );
  // A coarse primary pointer means a touchscreen without a mouse, i.e. a
  // device that answers keyboard focus with an on-screen keyboard.
  const isTouch = React.useSyncExternalStore(
    subscribeCoarsePointer,
    () => window.matchMedia(COARSE_POINTER).matches,
    () => false,
  );

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "j" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((open) => !open);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  // `window.print()` blocks the main thread, so calling it right after
  // `setOpen(false)` prints the page while the dialog is still up: React has
  // not committed the close yet, and the dialog's scroll lock still holds
  // `overflow: hidden` plus a scrollbar-width margin on <body>. Chrome carries
  // that into the printout as a scrollbar, which Ctrl+P never shows. So wait
  // for the lock to be released and the dialog to be gone — both stay through
  // the exit animation, ~300ms, and the lock sits on the overlay, which may
  // finish animating before the content does — and print the same page
  // Ctrl+P would.
  const printWhenClosed = () => {
    const deadline = performance.now() + 1000;
    const tick = () => {
      // Set by react-remove-scroll (via Radix) for exactly as long as the lock
      // is applied. The print stylesheet neutralises the lock as well, so a
      // renamed attribute costs nothing worse than printing a touch early.
      const stillClosing =
        document.body.hasAttribute("data-scroll-locked") ||
        document.querySelector("[role=dialog]") !== null;
      if (stillClosing && performance.now() < deadline) {
        requestAnimationFrame(tick);
        return;
      }
      window.print();
    };
    requestAnimationFrame(tick);
  };

  // On open the dialog focuses its first tabbable child, which is the search
  // input. On touch devices that raises the virtual keyboard and buries the
  // options, so focus the dialog itself instead — the input is one tap away
  // for anyone who actually wants to search.
  const handleOpenAutoFocus = (event: Event) => {
    if (!isTouch) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
  };

  return (
    <>
      <p className="fixed right-0 bottom-0 left-0 hidden border-t border-t-muted bg-background p-1 text-center text-sm text-muted-foreground xl:block print:hidden">
        Press{" "}
        <kbd className="pointer-events-none inline-flex h-5 items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-foreground opacity-100 select-none">
          <span className="text-xs">{isMac ? "⌘" : "Ctrl"} + </span>J
        </kbd>{" "}
        to open the command menu
      </p>
      <Button
        onClick={() => setOpen((open) => !open)}
        variant="outline"
        size="icon"
        aria-label="open command menu"
        className="fixed right-4 bottom-4 flex rounded-full shadow-2xl xl:hidden print:hidden"
      >
        <CommandIcon className="my-6 size-6" />
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        onOpenAutoFocus={handleOpenAutoFocus}
      >
        <CommandInput placeholder="Type a command or search..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          <CommandGroup heading="Actions">
            <CommandItem
              onSelect={() => {
                setOpen(false);
                printWhenClosed();
              }}
            >
              <Printer />
              <span>Print / Save as PDF</span>
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="Links">
            {links.map(({ url, name, icon: Icon }) => (
              <CommandItem
                key={url}
                onSelect={() => {
                  setOpen(false);
                  window.open(url, "_blank", "noopener,noreferrer");
                }}
              >
                {Icon && <Icon />}
                <span>{name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
};
