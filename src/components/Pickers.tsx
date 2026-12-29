import { CITIES, type City, CITY_KEYS } from "@/lib/cities";
import { type Kind, KINDS, type Mode, MODES } from "@/lib/types";

export const KIND_LABELS: Record<Kind, string> = { all: "Fark etmez", cafe: "Kafe", restaurant: "Restoran", bar: "Bar", park: "Park", cinema: "Sinema" };
export const MODE_LABELS: Record<Mode, string> = { car: "Araçla", transit: "Toplu taşımayla" };

type Props<T> = { value: T; disabled?: boolean; onChange: (value: T) => void };

function Choice<T extends string>({ name, legend, options, labels, value, disabled, onChange }: Props<T> & {
  name: string;
  legend: string;
  options: readonly T[];
  labels: (option: T) => string;
}) {
  return (
    <fieldset className="choice" disabled={disabled}>
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option}>
          <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
          <span>{labels(option)}</span>
        </label>
      ))}
    </fieldset>
  );
}

export const KindPicker = (props: Props<Kind>) => (
  <Choice {...props} name="kind" legend="Nasıl bir yer olsun?" options={KINDS} labels={(k) => KIND_LABELS[k]} />
);

export const CityPicker = (props: Props<City>) => (
  <Choice {...props} name="city" legend="Hangi şehirde?" options={CITY_KEYS} labels={(c) => CITIES[c].name} />
);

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
