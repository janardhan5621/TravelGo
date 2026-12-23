import { useRef, useState, type MouseEvent, type ReactNode } from 'react';

interface TiltFlipCardProps {
  front: ReactNode;
  back?: ReactNode;
  flipped?: boolean;
  onClick?: () => void;
  className?: string;
}

export function TiltFlipCard({
  front,
  back,
  flipped = false,
  onClick,
  className = '',
}: TiltFlipCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el || flipped) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const ry = (x - 0.5) * 14;
    const rx = (0.5 - y) * 12;
    setTilt({ rx, ry, gx: x * 100, gy: y * 100, active: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const transformStyle = flipped
    ? 'perspective(1100px) rotateY(180deg)'
    : `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) ${
        tilt.active ? 'translateY(-4px) scale(1.012)' : 'translateY(0px) scale(1)'
      }`;

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      className={`tg-tilt-wrap ${className}`}
    >
      <div
        className="tg-tilt-inner"
        style={{
          transform: transformStyle,
          boxShadow: tilt.active
            ? '0 0 0 1px rgba(56, 189, 248, 0.45), 0 24px 42px -18px rgba(3, 105, 161, 0.48), 0 10px 20px -12px rgba(2, 6, 23, 0.65)'
            : '0 8px 22px -14px rgba(2, 6, 23, 0.55)',
        }}
      >
        <div className="tg-tilt-face tg-tilt-front">
          {front}
          {tilt.active && !flipped && (
            <div
              className="pointer-events-none absolute inset-0 rounded-xl transition-opacity duration-200"
              style={{
                background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(125,211,252,0.18), transparent 58%)`,
              }}
            />
          )}
        </div>
        {back && <div className="tg-tilt-face tg-tilt-back">{back}</div>}
      </div>
    </div>
  );
}
