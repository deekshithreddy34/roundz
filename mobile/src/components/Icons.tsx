import type { ColorValue } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

/** The website's icon set (client/src/components/Icons.tsx), drawn with react-native-svg. */
type P = { size?: number; color: ColorValue; filled?: boolean };

function Base({ size = 20, color, filled, children }: P & { children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : "none"} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

export const HeartPath = "M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.6 0 5.8 3.6 4.5 7.1-1.8 4.8-9.3 9.4-9.3 9.4Z";

export const Heart = (p: P) => (
  <Base {...p}>
    <Path d={HeartPath} />
  </Base>
);
export const Close = (p: P) => (
  <Base {...p}>
    <Path d="M6 6l12 12M18 6 6 18" />
  </Base>
);
export const Camera = (p: P) => (
  <Base {...p}>
    <Path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.3l1.4-2h5.6l1.4 2h1.3A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z" />
    <Circle cx="12" cy="12.5" r="3.5" />
  </Base>
);
export const Check = (p: P) => (
  <Base {...p}>
    <Path d="m5 12.5 4.5 4.5L19 7.5" />
  </Base>
);
export const Shield = (p: P) => (
  <Base {...p}>
    <Path d="M12 3 5 6v5.5c0 4.3 3 7.9 7 9.5 4-1.6 7-5.2 7-9.5V6l-7-3Z" />
    <Path d="m9 12 2 2 4-4" />
  </Base>
);
export const Chat = (p: P) => (
  <Base {...p}>
    <Path d="M20 12a8 8 0 0 1-11.8 7l-4.2 1 1.1-3.9A8 8 0 1 1 20 12Z" />
  </Base>
);
export const Clock = (p: P) => (
  <Base {...p}>
    <Circle cx="12" cy="12" r="8.5" />
    <Path d="M12 7.5V12l3 2" />
  </Base>
);
export const Users = (p: P) => (
  <Base {...p}>
    <Circle cx="9" cy="8.5" r="3.5" />
    <Path d="M2.5 20c.6-3.4 3.3-5.5 6.5-5.5s5.9 2.1 6.5 5.5" />
    <Circle cx="17" cy="9.5" r="2.5" />
    <Path d="M16.5 14.6c2.6.2 4.4 2 5 4.9" />
  </Base>
);
export const Pen = (p: P) => (
  <Base {...p}>
    <Path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
  </Base>
);
export const ArrowLeft = (p: P) => (
  <Base {...p}>
    <Path d="M15 5l-7 7 7 7" />
  </Base>
);
export const ArrowRight = (p: P) => (
  <Base {...p}>
    <Path d="M5 12h14M13 6l6 6-6 6" />
  </Base>
);
export const Lock = (p: P) => (
  <Base {...p}>
    <Rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
    <Path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
  </Base>
);
export const Send = (p: P) => (
  <Base {...p}>
    <Path d="M4 12 20 4l-6 16-3-7-7-1Z" />
  </Base>
);
export const Calendar = (p: P) => (
  <Base {...p}>
    <Rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <Path d="M3.5 10h17M8 3v4M16 3v4" />
  </Base>
);
export const User = (p: P) => (
  <Base {...p}>
    <Circle cx="12" cy="8.5" r="4" />
    <Path d="M4.5 20.5c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6" />
  </Base>
);
export const Plus = (p: P) => (
  <Base {...p}>
    <Path d="M12 5v14M5 12h14" />
  </Base>
);
export const Mail = (p: P) => (
  <Base {...p}>
    <Rect x="3" y="5" width="18" height="14" rx="2" />
    <Path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
  </Base>
);
