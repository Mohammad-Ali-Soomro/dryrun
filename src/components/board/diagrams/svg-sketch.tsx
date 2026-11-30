export function wobbleRectPath(x: number, y: number, w: number, h: number, seed = 1): string {
  const j = (offset: number) => (((seed * 9301 + offset * 49297) % 233280) / 233280 - 0.5) * 2.2;
  const x2 = x + w;
  const y2 = y + h;
  return [
    `M ${x + j(1)} ${y + j(2)}`,
    `Q ${(x + x2) / 2} ${y + j(3)}, ${x2 + j(4)} ${y + j(5)}`,
    `Q ${x2 + j(6)} ${(y + y2) / 2}, ${x2 + j(7)} ${y2 + j(8)}`,
    `Q ${(x + x2) / 2} ${y2 + j(9)}, ${x + j(10)} ${y2 + j(11)}`,
    `Q ${x + j(12)} ${(y + y2) / 2}, ${x + j(1)} ${y + j(2)}`,
  ].join(" ");
}

export function wobbleLinePath(x1: number, y1: number, x2: number, y2: number, seed = 1): string {
  const j = (offset: number) => (((seed * 7919 + offset * 15485863) % 233280) / 233280 - 0.5) * 2.4;
  const mx = (x1 + x2) / 2 + j(1);
  const my = (y1 + y2) / 2 + j(2);
  return `M ${x1} ${y1} Q ${mx} ${my}, ${x2} ${y2}`;
}

export const INK = "#1F3A8A";
export const DARK_INK = "#111827";
export const PAPER = "#FBFAF6";
export const HIGHLIGHT = "#FDE68A";
export const CORRECT = "#16A34A";
export const WRONG = "#DC2626";
