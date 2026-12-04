import Image from "next/image";
import logo from "../../../../assets/logo.jpeg";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  size?: "auth" | "nav" | "mobile";
  priority?: boolean;
};

export function BrandMark({ size = "auth", priority = false }: BrandMarkProps) {
  return (
    <span
      className={cn(
        "inline-flex overflow-hidden rounded-xl shadow-[0_0.35rem_1rem_rgb(36_73_164_/_18%)]",
        size === "auth" && "mx-auto w-[min(100%,11rem)]",
        size === "nav" && "w-[4.5rem]",
        size === "mobile" && "w-11 rounded-lg shadow-none",
      )}
    >
      <Image
        src={logo}
        alt="Kubo Maker Studio"
        className="block h-auto w-full"
        sizes={size === "auth" ? "11rem" : size === "nav" ? "4.5rem" : "2.75rem"}
        priority={priority}
      />
    </span>
  );
}
