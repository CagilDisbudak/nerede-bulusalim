import { type Day, DAYS, type Kind, KINDS, type Mode, MODES } from "@/lib/types";

export const KIND_LABELS: Record<Kind, string> = { all: "Fark etmez", cafe: "Kafe", restaurant: "Restoran", bar: "Bar", park: "Park", cinema: "Sinema" };
export const MODE_LABELS: Record<Mode, string> = { car: "Araçla", transit: "Toplu taşımayla" };

type Props<T> = { value: T; disabled?: boolean; onChange: (value: T) => void };

/** Önerilerin üstünde duran mekân türü sekmeleri. */
export function KindPicker({ value, disabled, onChange }: Props<Kind>) {
  return (
    <fieldset className="kinds" disabled={disabled}>
      <legend className="hidden">Nasıl bir yer olsun?</legend>
      {KINDS.map((kind) => (
        <label key={kind}>
          <input type="radio" name="kind" checked={value === kind} onChange={() => onChange(kind)} />
          <span>{KIND_LABELS[kind]}</span>
        </label>
      ))}
    </fieldset>
  );
}

export const DAY_LABELS: Record<Day, string> = { weekday: "Hafta içi akşam", weekend: "Hafta sonu" };
/** Toplu taşımayla gelen varsa: süreler hangi günün seferlerine göre. */
export function DayPicker({ value, disabled, onChange }: Props<Day>) {
  return (
    <fieldset className="days" disabled={disabled}>
      <legend className="hidden">Toplu taşıma hangi güne göre hesaplansın?</legend>
      {DAYS.map((day) => (
        <label key={day}>
          <input type="radio" name="day" checked={value === day} onChange={() => onChange(day)} />
          <span>{DAY_LABELS[day]}</span>
        </label>
      ))}
    </fieldset>
  );
}

const SHAPES: Record<Mode, string> = {
  car: "M5 11l1.6-4.6A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.4L19 11M5 11h14a2 2 0 0 1 2 2v4H3v-4a2 2 0 0 1 2-2zM5 17v2M19 17v2M7 14h.01M17 14h.01",
  transit: "M7 3.5h10a3 3 0 0 1 3 3V17H4V6.5a3 3 0 0 1 3-3zM4 11.5h16M7 17v3M17 17v3M8 14.3h.01M16 14.3h.01",
};
export const ModeIcon = ({ mode }: { mode: Mode }) => (
  <svg className="mode-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={SHAPES[mode]} />
  </svg>
);

/** Bir kişinin nasıl geleceği: yer kutusunun sağında simge olarak durur, dokununca seçenekler açılır. */
export function ModePicker({ value, disabled, onChange, question }: Props<Mode> & { question: string }) {
  return (
    <label className="mode" title={MODE_LABELS[value]}>
      <ModeIcon mode={value} />
      <select aria-label={question} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as Mode)}>
        {MODES.map((mode) => (
          <option key={mode} value={mode}>
            {MODE_LABELS[mode]}
          </option>
        ))}
      </select>
    </label>
  );
}
