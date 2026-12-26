import { useMemo } from 'react';
import { picture } from '../jamma/avatar/draw';
import { HEIGHT, WIDTH } from '../jamma/avatar/rig';

type Props = {
  avatar: unknown;
  /** The part of the picture to show, as `x y width height`. All of it unless given. */
  view?: string;
  /** What a screen reader calls it. Left out, it is decoration beside a name. */
  label?: string;
  className?: string;
};

/** A player, drawn. It is the same picture jamma gives a game. */
export function Avatar({ avatar, view, label = '', className }: Props) {
  // Drawn again only when what is worn changes, so the picture doesn't flicker as a page redraws.
  const worn = JSON.stringify(avatar);
  const address = useMemo(() => {
    const [, , width = WIDTH, height = HEIGHT] = (view ?? '').split(' ').map(Number);
    const drawn = picture(JSON.parse(worn), { ...(view ? { view } : {}), size: { width, height } });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawn)}`;
  }, [worn, view]);

  return <img className={className} src={address} alt={label} />;
}
