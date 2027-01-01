"use client";

import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { avatarColor, type AvatarColor } from "@vineme/shared/src/avatar-color";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getInitials } from "@/lib/dashboard/utils";
import { cn } from "@/lib/utils";

/** The six avatar pairs from DESIGN.md, written out so Tailwind sees each class. */
const colorClasses: Record<AvatarColor, string> = {
  1: "bg-avatar-1 text-avatar-1-foreground",
  2: "bg-avatar-2 text-avatar-2-foreground",
  3: "bg-avatar-3 text-avatar-3-foreground",
  4: "bg-avatar-4 text-avatar-4-foreground",
  5: "bg-avatar-5 text-avatar-5-foreground",
  6: "bg-avatar-6 text-avatar-6-foreground",
};

interface PersonAvatarProps {
  /**
   * The person's `users.id`. It picks their initials colour, the same one the
   * mobile app uses. Never pass a name. Without it, initials are grey (pair 6).
   */
  personId?: string | null;
  name: string;
  /** `users.avatar_url`. Falls back to initials if empty or the image fails. */
  src?: string | null;
  className?: string;
  fallbackClassName?: string;
  /**
   * Tapping the photo enlarges it in a lightbox, growing out from where it
   * sits. Use it in drawers. Initials never enlarge.
   */
  enlargeable?: boolean;
}

export function PersonAvatar({
  personId,
  name,
  src,
  className,
  fallbackClassName,
  enlargeable = false,
}: PersonAvatarProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const anchorRef = useRef<HTMLSpanElement>(null);

  const avatar = (
    <Avatar className={cn("shrink-0", className)}>
      {src ? (
        <AvatarImage
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onLoadingStatusChange={(status) => setIsLoaded(status === "loaded")}
        />
      ) : null}
      <AvatarFallback
        className={cn(
          "font-semibold",
          colorClasses[personId ? avatarColor(personId) : 6],
          fallbackClassName,
        )}
      >
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  );

  if (!enlargeable) return avatar;

  // The wrapper is always there, so the image never remounts and reloads.
  return (
    <span
      ref={anchorRef}
      className={cn(
        "relative inline-flex shrink-0 rounded-full",
        // The photo has "moved" into the lightbox while it's open.
        isOpen && "[&>[data-slot=avatar]]:invisible",
      )}
    >
      {avatar}
      {src && isLoaded ? (
        <PhotoLightbox
          name={name}
          src={src}
          anchorRef={anchorRef}
          onOpenChange={setIsOpen}
        />
      ) : null}
    </span>
  );
}

// The `surface-enter` and `surface-exit` motion tokens in DESIGN.md.
const ENTER = { duration: 240, easing: "cubic-bezier(0.2, 0, 0, 1)" };
const EXIT = { duration: 160, easing: "cubic-bezier(0.3, 0, 1, 1)" };

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Keyframes that move `image` from where the small avatar sits to its own place. */
function growFrom(anchor: HTMLElement, image: HTMLElement): Keyframe[] {
  if (prefersReducedMotion()) return [{ opacity: 0 }, { opacity: 1 }];
  const from = anchor.getBoundingClientRect();
  const to = image.getBoundingClientRect();
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  const scale = from.width / to.width;
  return [
    {
      transform: `translate(${x}px, ${y}px) scale(${scale})`,
      // A circle while small: half the width, before the scale.
      borderRadius: `${to.width / 2}px`,
    },
    {
      transform: "none",
      borderRadius: getComputedStyle(image).borderRadius,
    },
  ];
}

/** Fades the card's surface and header in, or out with `reverse`. */
const fadeIn: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];

function PhotoLightbox({
  name,
  src,
  anchorRef,
  onOpenChange,
}: {
  name: string;
  src: string;
  anchorRef: React.RefObject<HTMLSpanElement | null>;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  const setBoth = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange(next);
    },
    [onOpenChange],
  );

  // The close button, Escape or a click outside: shrink back, then close.
  const close = useCallback(() => {
    const image = imageRef.current;
    const anchor = anchorRef.current;
    if (isClosing) return;
    if (!image || !anchor) {
      setBoth(false);
      return;
    }
    setIsClosing(true);
    const timing = { ...EXIT, fill: "forwards" as const };
    for (const element of [surfaceRef.current, headerRef.current]) {
      element?.animate([...fadeIn].reverse(), timing);
    }
    const animation = image.animate(growFrom(anchor, image).reverse(), timing);
    const finish = () => {
      setIsClosing(false);
      setBoth(false);
    };
    animation.finished.then(finish, finish);
  }, [anchorRef, isClosing, setBoth]);

  // Once the card is laid out, grow the photo out of the avatar while the
  // card fades in around it.
  useLayoutEffect(() => {
    const image = imageRef.current;
    const anchor = anchorRef.current;
    if (!open || !image || !anchor) return;
    image.animate(growFrom(anchor, image), ENTER);
    for (const element of [surfaceRef.current, headerRef.current]) {
      element?.animate(fadeIn, ENTER);
    }
  }, [open, anchorRef]);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => (next ? setBoth(true) : close())}
    >
      <Dialog.Trigger
        aria-label={`Enlarge ${name}’s photo`}
        className="absolute inset-0 cursor-zoom-in rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5"
      />
      <Dialog.Portal>
        <Dialog.Backdrop
          className={cn(
            "fixed inset-0 z-50 bg-black/64 backdrop-blur-sm transition-opacity duration-240 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
            isClosing && "opacity-0 duration-160",
          )}
        />
        <Dialog.Viewport className="fixed inset-0 z-50 grid place-items-center p-6">
          <Dialog.Popup className="relative w-full max-w-[min(var(--container-md),75dvh)] outline-none">
            {/* The card's surface sits behind the photo, so it can fade on its own. */}
            <div
              ref={surfaceRef}
              aria-hidden
              className="absolute inset-0 rounded-2xl border bg-card shadow-lg"
            />
            <div className="relative p-2">
              <div
                ref={headerRef}
                className="flex items-center justify-between gap-3 pb-2 pl-2"
              >
                <Dialog.Title className="truncate font-semibold">
                  {name}
                </Dialog.Title>
                <Dialog.Close
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Close photo"
                    />
                  }
                >
                  <XIcon aria-hidden />
                </Dialog.Close>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element -- avatar URLs come from many hosts, as in AvatarImage. */}
              <img
                ref={imageRef}
                src={src}
                alt={`${name}’s photo`}
                referrerPolicy="no-referrer"
                className="aspect-square w-full rounded-[calc(var(--radius-2xl)-var(--spacing)*2-1px)] bg-muted object-cover"
              />
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
