import Image from "next/image";

// BasketID mark plus wordmark. The wordmark carries the name, so the mark is decorative.
export default function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Image
        src="/brand/basketid-mark.svg"
        alt=""
        width={size}
        height={size}
        unoptimized
      />
      <span
        className="font-display font-extrabold tracking-wide leading-none"
        style={{ fontSize: size * 0.75 }}
      >
        <span className="text-ball">Basket</span>
        <span className="text-circuit">ID</span>
      </span>
    </span>
  );
}
