import Image from "next/image";

export function Fox({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/fox.svg"
      alt=""
      width={size}
      height={Math.round(size * 1.125)}
      className={className}
    />
  );
}
