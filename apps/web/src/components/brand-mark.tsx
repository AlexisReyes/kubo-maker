import Image from "next/image";
import logo from "../../../../assets/logo.jpeg";

type BrandMarkProps = {
  size?: "auth" | "nav" | "mobile";
  priority?: boolean;
};

export function BrandMark({ size = "auth", priority = false }: BrandMarkProps) {
  const className =
    size === "nav" ? "brand-mark brand-mark--nav" : size === "mobile" ? "brand-mark brand-mark--mobile" : "brand-mark brand-mark--auth";

  return (
    <span className={className}>
      <Image
        src={logo}
        alt="Kubo Maker Studio"
        sizes={size === "auth" ? "11rem" : size === "nav" ? "4.5rem" : "2.75rem"}
        priority={priority}
      />
    </span>
  );
}
