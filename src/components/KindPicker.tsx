import { type Kind, KINDS } from "@/lib/types";

const LABELS: Record<Kind, string> = { all: "Fark etmez", cafe: "Kafe", restaurant: "Restoran" };

type Props = { value: Kind; disabled?: boolean; onChange: (kind: Kind) => void };

export function KindPicker({ value, disabled, onChange }: Props) {
  return (
    <fieldset className="kinds" disabled={disabled}>
      <legend>Nasıl bir yer olsun?</legend>
      {KINDS.map((kind) => (
        <label key={kind}>
          <input type="radio" name="kind" checked={value === kind} onChange={() => onChange(kind)} />
          <span>{LABELS[kind]}</span>
        </label>
      ))}
    </fieldset>
  );
}
