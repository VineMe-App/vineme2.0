import Image from "next/image";
import { cn } from "@/lib/utils";

const sources = {
  // The vine mark on its own.
  mark: {
    light: "/images/vineme-assets/LOGO/vineme_svg-04.svg",
    dark: "/images/vineme-assets/LOGO/vineme_svg-10.svg",
    width: 90,
    height: 90,
  },
  // The "VineMe" wordmark.
  wordmark: {
    light: "/images/vineme-assets/LOGO/vineme_svg-05.svg",
    dark: "/images/vineme-assets/LOGO/vineme_svg-05-cream.svg",
    width: 111,
    height: 30,
  },
} as const;

interface VineMeLogoProps {
  variant: keyof typeof sources;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  priority?: boolean;
}

/**
 * The VineMe logo in Deep Faith on light pages and Beige in dark mode
 * (DESIGN.md, "Dark mode"). Both images render; CSS shows the one for the
 * current mode, so there's no flash when the page loads.
 */
export function VineMeLogo({
  variant,
  alt,
  className,
  width,
  height,
  priority,
}: VineMeLogoProps) {
  const source = sources[variant];
  const size = {
    width: width ?? source.width,
    height: height ?? source.height,
  };

  return (
    <>
      <Image
        src={source.light}
        alt={alt}
        {...size}
        className={cn(className, "dark:hidden")}
        priority={priority}
      />
      <Image
        src={source.dark}
        alt={alt}
        {...size}
        className={cn(className, "not-dark:hidden")}
        priority={priority}
      />
    </>
  );
}
