import { useState } from 'react';

/** A wheel as its maker shows it, or an empty ring in its place where the picture does not come. */
export function WheelImage({ src, lazy }: { src: string | undefined; lazy?: boolean }) {
  const [lost, setLost] = useState(false);
  if (!src || lost) return <i className="tile-blank" />;
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      loading={lazy ? 'lazy' : undefined}
      decoding={lazy ? 'async' : undefined}
      onError={() => setLost(true)}
    />
  );
}
