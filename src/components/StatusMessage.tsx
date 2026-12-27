export type Msg = { kind: "success" | "warning" | "error"; text: string } | null;

const STYLES = {
  success: { className: "border-ok-line text-ok", prefix: "" },
  warning: { className: "border-ball text-ball-soft", prefix: "Check: " },
  error: { className: "border-bad-line text-bad", prefix: "Error: " },
};

// "Saved." in green, "Check: ..." in orange or "Error: ..." in red.
// The words "Check" and "Error" mean colour never carries the meaning alone.
export default function StatusMessage({ msg }: { msg: NonNullable<Msg> }) {
  const { className, prefix } = STYLES[msg.kind];
  return (
    <div
      role={msg.kind === "error" ? "alert" : "status"}
      className={`rounded-xl border bg-surface px-4 py-3 text-sm ${className}`}
    >
      {prefix ? (
        <>
          <span className="font-semibold">{prefix}</span>
          {msg.text}
        </>
      ) : (
        <span className="font-semibold">{msg.text}</span>
      )}
    </div>
  );
}
