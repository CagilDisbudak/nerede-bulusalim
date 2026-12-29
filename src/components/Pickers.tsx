import { type Kind, KINDS, type Mode, MODES } from "@/lib/types";

const KIND_LABELS: Record<Kind, string> = { all: "Fark etmez", cafe: "Kafe", restaurant: "Restoran" };
export const MODE_LABELS: Record<Mode, string> = { car: "Araçla", transit: "Toplu taşımayla" };

type Props<T> = { value: T; disabled?: boolean; onChange: (value: T) => void };

export function KindPicker({ value, disabled, onChange }: Props<Kind>) {
  return (
    <fieldset className="choice" disabled={disabled}>
      <legend>Nasıl bir yer olsun?</legend>
      {KINDS.map((kind) => (
        <label key={kind}>
          <input type="radio" name="kind" checked={value === kind} onChange={() => onChange(kind)} />
          <span>{KIND_LABELS[kind]}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Bir kişinin nasıl geleceği; kişi satırının içinde durur. */
export function ModePicker({ value, disabled, onChange, question }: Props<Mode> & { question: string }) {
  return (
    <select className="mode" aria-label={question} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as Mode)}>
      {MODES.map((mode) => (
        <option key={mode} value={mode}>
          {MODE_LABELS[mode]}
        </option>
      ))}
    </select>
  );
}
