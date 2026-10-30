import Link from "next/link";

type Variant = "primary" | "secondary";

const base =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-base transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit focus-visible:ring-offset-2 focus-visible:ring-offset-court disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "bg-ball font-bold text-court hover:bg-ball-soft",
  secondary: "border border-circuit font-semibold text-circuit-soft hover:bg-circuit/12",
};

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  href?: undefined;
};

type LinkProps = Omit<React.ComponentProps<typeof Link>, "href"> & {
  variant?: Variant;
  href: string;
};

// Renders a real <button>, or a link styled as a button when `href` is given.
export default function Button(props: ButtonProps | LinkProps) {
  const { variant = "primary", className = "", ...rest } = props;
  const classes = `${base} ${variants[variant]} ${className}`;

  if (typeof rest.href === "string") {
    return <Link {...(rest as Omit<LinkProps, "variant">)} className={classes} />;
  }
  const { type = "button", ...buttonProps } = rest as Omit<ButtonProps, "variant">;
  return <button type={type} {...buttonProps} className={classes} />;
}
