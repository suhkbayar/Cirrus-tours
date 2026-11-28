import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import type { MouseEvent, RefObject } from 'react';
import { useLocation, useNavigationType } from 'react-router';

gsap.registerPlugin(useGSAP);

type TourCardOrigin = {
  tourId: string;
  left: number;
  top: number;
  width: number;
  height: number;
  radius: string;
  zoom: number;
};

export function captureTourCard(event: MouseEvent<HTMLAnchorElement>, tourId: string): TourCardOrigin | undefined {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const card = event.currentTarget;
  const photo = card.querySelector('img');
  if (!photo?.naturalWidth) return;

  const { left, top, width, height } = card.getBoundingClientRect();
  if (!width || !height || top >= window.innerHeight || top + height <= 0) return;

  return {
    tourId, left, top, width, height,
    radius: getComputedStyle(card.parentElement ?? card).borderTopLeftRadius,
    zoom: photo.getBoundingClientRect().width / width,
  };
}

export function useTourHeroMotion(
  tourId: string | undefined,
  hero: RefObject<HTMLElement | null>,
  overlay: RefObject<HTMLDivElement | null>,
) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const state = location.state as { tourCard?: TourCardOrigin } | null;
  const origin = state?.tourCard;
  const animate = navigationType === 'PUSH' && origin?.tourId === tourId && Boolean(origin);

  useGSAP(() => {
    const layer = overlay.current;
    const heroNode = hero.current;
    if (!animate || !origin || !layer || !heroNode) return;

    const media = gsap.matchMedia();
    let played = false;
    media.add('(prefers-reduced-motion: no-preference)', () => {
      if (played) return;
      played = true;
      const heroPhoto = heroNode.querySelector('img');
      const title = heroNode.querySelector('h1');
      const image = layer.querySelector('img');
      if (!heroPhoto || !title || !image) return;

      const { left, top, width, height } = heroPhoto.getBoundingClientRect();
      const heroTop = top + window.scrollY;

      gsap.set(layer, { visibility: 'visible' });
      const timeline = gsap.timeline({ defaults: { duration: 0.7, ease: 'power3.inOut' } })
        .fromTo(layer, {
          x: origin.left, y: origin.top, width: origin.width, height: origin.height, borderRadius: origin.radius,
        }, { x: left, y: heroTop, width, height, borderRadius: 0 }, 0)
        .fromTo(image, { scale: origin.zoom }, { scale: 1, duration: 0.7, ease: 'power3.inOut' }, 0)
        .fromTo(heroPhoto, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power2.out', clearProps: 'opacity' }, 0.48)
        .fromTo(title, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out', clearProps: 'opacity,transform' }, 0.47)
        .to(layer, { opacity: 0, duration: 0.22, ease: 'power2.out' }, 0.65)
        .set(layer, { clearProps: 'all' });

      const finish = () => { timeline.progress(1); };
      const interruptEvents = ['resize', 'wheel', 'touchmove', 'keydown'] as const;
      const stopWatching = () => {
        for (const event of interruptEvents) window.removeEventListener(event, finish);
      };
      for (const event of interruptEvents) window.addEventListener(event, finish, { passive: true });
      timeline.eventCallback('onComplete', stopWatching);

      return stopWatching;
    });

    return () => media.revert();
  }, { scope: hero, dependencies: [animate, location.key], revertOnUpdate: true });

  return animate;
}
