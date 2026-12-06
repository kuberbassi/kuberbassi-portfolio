import type { CSSProperties, ForwardRefExoticComponent, ReactNode, RefAttributes } from 'react';

export interface CarouselItemObject {
  id?: string | number;
  image?: string;
  alt?: string;
  icon?: ReactNode;
  title?: string;
  description?: string;
}

export type CarouselItem = ReactNode | CarouselItemObject | string;

export interface CarouselHandle {
  step: (direction: number) => void;
  goTo: (index: number) => void;
}

export interface CarouselProps {
  items?: CarouselItem[];
  baseWidth?: number | string;
  aspectRatio?: number;
  visibleCount?: number;
  cardHeight?: number;
  fillHeight?: boolean;
  peek?: number;
  gap?: number;
  radius?: number;
  frame?: boolean;
  plain?: boolean;
  effect?: 'tilt' | 'slide' | 'scale' | 'fade' | 'cube';
  indicator?: 'dots' | 'bars' | 'counter' | 'none';
  arrows?: boolean;
  autoplay?: boolean;
  autoplayDelay?: number;
  pauseOnHover?: boolean;
  loop?: boolean;
  draggable?: boolean;
  wheelAxis?: 'x' | 'both';
  round?: boolean;
  initialIndex?: number;
  theme?: 'dark' | 'light';
  ariaLabel?: string;
  viewportCursor?: string;
  onChange?: (index: number) => void;
  className?: string;
  controlsClassName?: string;
  style?: CSSProperties;
}

declare const Carousel: ForwardRefExoticComponent<CarouselProps & RefAttributes<CarouselHandle>>;

export default Carousel;
