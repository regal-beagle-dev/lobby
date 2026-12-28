import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { fits, type Setting, same, type Value } from '../jamma/settings';

// A run of clicks on plus, or on several times tables, is one change. This is how long the
// page waits after the last of them before it saves.
const SAVE_AFTER_MS = 400;

type DialProps = {
  setting: Setting;
  /** What it is now, in the place being looked at. */
  value: Value;
  /** What it goes back to: the default, or for one player, what everyone has. */
  under: Value;
  /** Whether this place has a value of its own for it. */
  own: boolean;
  /** Whose place this is, by name, when it is one player's. */
  who: string | undefined;
  /** A picture to show beside it. */
  picture?: ReactNode;
  /** Whether to say the range a number can take. */
  range?: boolean;
  /** Whether this is the one that was just saved. */
  saved: boolean;
  onChange: (value: Value) => void;
};

const said = (value: Value) => (typeof value === 'object' ? value.join(', ') : String(value));

/** One setting: its name, what it is now, and the way back to what it was. */
export function Dial(props: DialProps) {
  const { setting, value, under, own, who, picture, range = true, saved, onChange } = props;
  const id = useId();
  const [shown, show] = useSettled(value, onChange);
  const wide = 'choices' in setting;
  return (
    <li className={[`dial`, wide ? 'wide' : '', own ? 'changed' : ''].filter(Boolean).join(' ')}>
      {picture}
      {wide ? (
        <span className="name" id={id}>
          {setting.name}
        </span>
      ) : (
        <label className="name" htmlFor={id}>
          {setting.name}
        </label>
      )}
      {!('choices' in setting) ? (
        <Whole id={id} setting={setting} value={shown as number} onChange={show} />
      ) : setting.several ? (
        <Several
          labelledBy={id}
          choices={setting.choices}
          value={shown as readonly string[]}
          onChange={show}
        />
      ) : (
        <Choice
          labelledBy={id}
          choices={setting.choices}
          value={shown as string}
          onChange={(choice) => show(choice, true)}
        />
      )}
      <p className="small">
        {!wide && range && `From ${setting.min} to ${setting.max}. `}
        {own && (
          <>
            {who ? `Only for ${who}. Everyone has ${said(under)}.` : `It was ${said(under)}.`}{' '}
            <button
              type="button"
              className="quiet snug"
              aria-label={`Put ${setting.name} back`}
              onClick={() => show(under, true)}
            >
              Put back
            </button>
          </>
        )}
        {saved && (
          <span className="saved done" role="status">
            {' '}
            Saved!
          </span>
        )}
      </p>
    </li>
  );
}

/**
 * Shows a change at once and hands it on when the clicking stops, or straight away when
 * asked to. What is shown follows the saved value again once nothing is waiting.
 */
function useSettled(value: Value, onSettle: (value: Value) => void) {
  const [shown, setShown] = useState(value);
  const waiting = useRef<{ value: Value; timer: ReturnType<typeof setTimeout> } | undefined>(
    undefined,
  );
  const settle = useRef(onSettle);
  settle.current = onSettle;

  useEffect(() => {
    if (!waiting.current) setShown(value);
  }, [value]);

  // Leaving the page mid-thought still saves the last thing chosen.
  useEffect(
    () => () => {
      if (!waiting.current) return;
      clearTimeout(waiting.current.timer);
      settle.current(waiting.current.value);
    },
    [],
  );

  function show(next: Value, now = false) {
    if (waiting.current) clearTimeout(waiting.current.timer);
    waiting.current = undefined;
    setShown(next);
    const hand = () => {
      waiting.current = undefined;
      if (!same(next, value)) settle.current(next);
    };
    if (now) hand();
    else waiting.current = { value: next, timer: setTimeout(hand, SAVE_AFTER_MS) };
  }

  return [shown, show] as const;
}

type WholeProps = {
  id: string;
  setting: Extract<Setting, { min: number }>;
  value: number;
  onChange: (value: number, now?: boolean) => void;
};

/** A whole number: a box to type in, with less and more on either side. */
function Whole({ id, setting, value, onChange }: WholeProps) {
  const [typed, setTyped] = useState(String(value));
  useEffect(() => setTyped(String(value)), [value]);
  // A cost moves in fives, so getting from 150 to 100 isn't fifty presses.
  const step = setting.max - setting.min > 200 ? 5 : 1;
  const within = (wanted: number) => Math.min(setting.max, Math.max(setting.min, wanted));

  function finish() {
    const wanted = typed.trim() === '' ? Number.NaN : Number(typed);
    // What doesn't fit goes back to what it was, which is still what is saved.
    if (!fits(setting, wanted)) setTyped(String(value));
    else if (wanted !== value) onChange(wanted, true);
  }

  return (
    <div className="stepper">
      <button
        type="button"
        className="step"
        aria-label={`Less: ${setting.name}`}
        disabled={value <= setting.min}
        onClick={() => onChange(within(value - step))}
      >
        −
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        step={1}
        min={setting.min}
        max={setting.max}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.key === 'Enter') finish();
        }}
      />
      <button
        type="button"
        className="step"
        aria-label={`More: ${setting.name}`}
        disabled={value >= setting.max}
        onClick={() => onChange(within(value + step))}
      >
        +
      </button>
    </div>
  );
}

type ChoiceProps = {
  labelledBy: string;
  choices: readonly string[];
  value: string;
  onChange: (choice: string) => void;
};

// More than this many choices would fill a phone, so they go in a list to pick from.
const MOST_BUTTONS = 6;

/** One of a few words: a button for each, or a list when there are many. */
function Choice({ labelledBy, choices, value, onChange }: ChoiceProps) {
  if (choices.length > MOST_BUTTONS) {
    return (
      <select
        aria-labelledby={labelledBy}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {choices.map((choice) => (
          <option key={choice}>{choice}</option>
        ))}
      </select>
    );
  }
  return (
    <div className="buttons" role="radiogroup" aria-labelledby={labelledBy}>
      {choices.map((choice) => (
        // biome-ignore lint/a11y/useSemanticElements: a row of big buttons, which a radio input can't be styled into across browsers
        <button
          key={choice}
          type="button"
          className="pick"
          role="radio"
          aria-checked={choice === value}
          onClick={() => onChange(choice)}
        >
          {choice}
        </button>
      ))}
    </div>
  );
}

type SeveralProps = {
  labelledBy: string;
  choices: readonly string[];
  value: readonly string[];
  onChange: (chosen: readonly string[]) => void;
};

/** Several of a set: a button for each that is on or off. One always stays on. */
function Several({ labelledBy, choices, value, onChange }: SeveralProps) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset can't be laid out as a wrapping row in every browser
    <div className="buttons" role="group" aria-labelledby={labelledBy}>
      {choices.map((choice) => {
        const on = value.includes(choice);
        return (
          <button
            key={choice}
            type="button"
            className="pick"
            aria-pressed={on}
            disabled={on && value.length === 1}
            onClick={() =>
              onChange(choices.filter((each) => (each === choice ? !on : value.includes(each))))
            }
          >
            {choice}
          </button>
        );
      })}
    </div>
  );
}
