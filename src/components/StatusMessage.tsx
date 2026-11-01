export type Msg = { kind: "success" | "error"; text: string } | null;

// "Saved." in green, or "Error: ..." in red. The word "Error" means colour never carries the meaning alone.
export default function StatusMessage({ msg }: { msg: NonNullable<Msg> }) {
  const isError = msg.kind === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`rounded-xl border bg-surface px-4 py-3 text-sm ${
        isError ? "border-[#FF8F8F] text-[#FFA3A3]" : "border-[#6EE7A8] text-[#8EF0BE]"
      }`}
    >
      {isError ? (
        <>
          <span className="font-semibold">Error: </span>
          {msg.text}
        </>
      ) : (
        <span className="font-semibold">{msg.text}</span>
      )}
    </div>
  );
}
