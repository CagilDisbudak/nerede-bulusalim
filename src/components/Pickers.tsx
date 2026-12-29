import { type Kind, KINDS, type Mode, MODES } from "@/lib/types";

type Props<T> = { value: T; disabled?: boolean; onChange: (value: T) => void };

function Choice<T extends string>(props: Props<T> & { name: string; question: string; options: readonly T[]; labels: Record<T, string> }) {
  return (
    <fieldset className="choice" disabled={props.disabled}>
      <legend>{props.question}</legend>
      {props.options.map((option) => (
        <label key={option}>
          <input type="radio" name={props.name} checked={props.value === option} onChange={() => props.onChange(option)} />
          <span>{props.labels[option]}</span>
        </label>
      ))}
    </fieldset>
  );
}

const KIND_LABELS: Record<Kind, string> = { all: "Fark etmez", cafe: "Kafe", restaurant: "Restoran" };
const MODE_LABELS: Record<Mode, string> = { car: "Araçla", transit: "Toplu taşımayla" };

export const KindPicker = (props: Props<Kind>) => (
  <Choice {...props} name="kind" question="Nasıl bir yer olsun?" options={KINDS} labels={KIND_LABELS} />
);
export const ModePicker = (props: Props<Mode>) => (
  <Choice {...props} name="mode" question="Nasıl geliyorsunuz?" options={MODES} labels={MODE_LABELS} />
);
