import Link from "next/link";

type Variant = "primary" | "secondary";
type Size = "md" | "sm";

const base =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit focus-visible:ring-offset-2 focus-visible:ring-offset-court disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "bg-ball font-bold text-court hover:bg-ball-soft",
  secondary: "border border-circuit font-semibold text-circuit-soft hover:bg-circuit/12",
};

// "sm" keeps the 48px touch height but uses less side padding, for tight spots like the top bar
const sizes: Record<Size, string> = {
  md: "px-5 text-base",
  sm: "whitespace-nowrap px-3 text-sm",
};

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  href?: undefined;
};

type LinkProps = Omit<React.ComponentProps<typeof Link>, "href"> & {
  variant?: Variant;
  size?: Size;
  href: string;
};

// Renders a real <button>, or a link styled as a button when `href` is given.
export default function Button(props: ButtonProps | LinkProps) {
  const { variant = "primary", size = "md", className = "", ...rest } = props;
  const classes = `${base} ${variants[variant]} ${sizes[size]} ${className}`;

  if (typeof rest.href === "string") {
    return <Link {...(rest as Omit<LinkProps, "variant" | "size">)} className={classes} />;
  }
  const { type = "button", ...buttonProps } = rest as Omit<ButtonProps, "variant" | "size">;
  return <button type={type} {...buttonProps} className={classes} />;
}
