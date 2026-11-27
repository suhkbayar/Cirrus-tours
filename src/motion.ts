import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useRef, type RefObject } from 'react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const fullFrame = 'inset(0% 0% 0% 0%)';

const storyMotion: Record<string, { mask: string; from: gsap.TweenVars; to?: gsap.TweenVars; duration: number }> = {
  'gobi-dunes': { mask: 'inset(0% 90% 0% 0%)', from: { scale: 1.14, xPercent: -5 }, duration: 0.85 },
  ger: { mask: 'inset(18% 0% 0% 0%)', from: { scale: 1.10, yPercent: 4 }, duration: 0.72 },
  'altai-eagle': { mask: fullFrame, from: { scale: 1 }, to: { scale: 1.09, transformOrigin: '36% 61%' }, duration: 0.96 },
  naadam: { mask: 'inset(0% 0% 0% 75%)', from: { scale: 1.13, xPercent: 5 }, duration: 0.48 },
  'erdene-zuu': { mask: 'inset(0% 0% 36% 0%)', from: { scale: 1.13, yPercent: -4 }, duration: 0.8 },
};

export function useDestinationMotion(scope: RefObject<HTMLDivElement | null>, selected: number) {
  const previous = useRef(selected);

  useGSAP(() => {
    const outgoingIndex = previous.current;
    previous.current = selected;

    const within = gsap.utils.selector(scope);
    const route = within<SVGPathElement>('[data-destination-route]')[0];
    const layers = within<HTMLElement>('[data-destination-photo]');
    const incoming = layers[selected];
    const media = gsap.matchMedia();

    media.add('(prefers-reduced-motion: no-preference)', () => {
      const drawRoute = { strokeDashoffset: 0, autoRound: false, duration: 0.78, ease: 'power2.inOut', clearProps: 'strokeDashoffset' };

      if (outgoingIndex === selected) {
        gsap.fromTo(route, { strokeDashoffset: 1 }, {
          ...drawRoute,
          scrollTrigger: { trigger: within('.destination-map')[0], start: 'top 90%', once: true },
        });
        return;
      }

      const mask = selected > outgoingIndex ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)';
      gsap.timeline({ defaults: { ease: 'power3.out' } })
        .fromTo(route, { strokeDashoffset: 1 }, drawRoute, 0)
        .set(layers[outgoingIndex], { opacity: 1 })
        .fromTo(incoming, { zIndex: 1, clipPath: mask }, { clipPath: fullFrame, duration: 0.64 }, 0)
        .fromTo(incoming.querySelector('img'), { scale: 1.09 }, { scale: 1, duration: 0.82 }, 0)
        .fromTo(within('.destination-copy > :not(a)'), { opacity: 0, y: 12 }, { opacity: 1, y: 0, stagger: 0.065, duration: 0.44 }, 0.08)
        .set(layers[outgoingIndex], { clearProps: 'opacity' }, 0.64);
    });

    return () => media.revert();
  }, { scope, dependencies: [selected], revertOnUpdate: true });
}

export function useHomeMotion(scope: RefObject<HTMLDivElement | null>, setChapter: (index: number) => void) {
  useGSAP(() => {
    const media = gsap.matchMedia();
    const within = gsap.utils.selector(scope);
    const chapters = within<HTMLElement>('[data-chapter]');
    const hero = within<HTMLElement>('.hero')[0];

    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.to('[data-hero-photo]', {
        yPercent: 12,
        ease: 'none',
        scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
      });

      for (const section of within<HTMLElement>('[data-scroll-section]')) {
        const line = section.querySelector('[data-section-rule]');
        if (line) {
          gsap.from(line, {
            scaleX: 0,
            ease: 'none',
            scrollTrigger: { trigger: section, start: 'top 96%', end: 'top 60%', scrub: true },
          });
        }
      }

      for (const block of within<HTMLElement>('[data-reveal], [data-card]')) {
        gsap.from(block, {
          y: block.hasAttribute('data-card') ? 24 : 30,
          opacity: 0,
          duration: 0.72,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
          scrollTrigger: { trigger: block, start: 'top 95%', once: true },
        });
      }

      for (const chapter of chapters) {
        const theme = storyMotion[chapter.dataset.chapter ?? ''];
        gsap.fromTo(chapter.querySelectorAll('.story-chapter-copy > :not(a)'), { y: 17, opacity: 0 }, {
          y: 0, opacity: 1, duration: (theme?.duration ?? 0.8) * 0.78,
          stagger: 0.075, ease: 'power3.out',
          clearProps: 'opacity,transform',
          scrollTrigger: { trigger: chapter.querySelector('.story-chapter-copy'), start: 'top 94%', once: true },
        });
      }
    });

    media.add('(max-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
      for (const photo of within<HTMLElement>('.story-inline-photo')) {
        gsap.fromTo(photo, { y: 18, opacity: 0.65 }, {
          y: 0, opacity: 1, duration: 0.6, ease: 'power2.out',
          clearProps: 'opacity,transform',
          scrollTrigger: { trigger: photo, start: 'top 92%', once: true },
        });
      }
    });

    media.add('(min-width: 901px) and (prefers-reduced-motion: no-preference)', (context) => {
      const scene = within<HTMLElement>('.story-layout')[0];
      const layers = within<HTMLElement>('[data-story-layer]');
      const progress = within<HTMLElement>('[data-story-progress]')[0];
      let active = -1;
      let transition: gsap.core.Timeline | undefined;
      let chapterStarts = chapters.map((chapter) => chapter.offsetTop);

      gsap.set(layers.slice(1), { opacity: 0 });
      const swap = context.add('showStory', (index: number) => {
        if (index === active) return;
        transition?.progress(1).kill();
        const outgoing = layers[active];
        const incoming = layers[index];
        const theme = storyMotion[chapters[index].dataset.chapter ?? ''] ?? storyMotion.ger;
        active = index;
        setChapter(index);

        gsap.set(incoming, { opacity: 1, zIndex: 1, clipPath: fullFrame });
        if (!outgoing) return;

        transition = gsap.timeline({ defaults: { ease: 'power2.inOut', duration: theme.duration } })
          .set(outgoing, { zIndex: 0 })
          .fromTo(incoming, { clipPath: theme.mask, opacity: 0.25 }, { clipPath: fullFrame, opacity: 1 }, 0)
          .fromTo(incoming.querySelector('img'), { transformOrigin: '50% 50%', ...theme.from }, {
            xPercent: 0, yPercent: 0, scale: 1, ...theme.to,
          }, 0)
          .fromTo(incoming.querySelector('.story-caption'), { opacity: 0, y: 9 }, { opacity: 1, y: 0, duration: 0.32 }, theme.duration * 0.45)
          .set(outgoing, { opacity: 0 });
      });

      swap(0);
      gsap.fromTo(layers[0], { clipPath: storyMotion['gobi-dunes'].mask }, {
        clipPath: fullFrame, duration: 0.85, ease: 'power2.out',
        scrollTrigger: { trigger: scene, start: 'top bottom', once: true },
      });

      const updateChapter = (trigger: ScrollTrigger) => {
        const distance = trigger.scroll() - trigger.start;
        const next = chapterStarts.findIndex((start) => start > distance);
        swap(next === -1 ? chapters.length - 1 : Math.max(0, next - 1));
      };

      gsap.fromTo(progress, { scaleY: 0 }, {
        scaleY: 1, ease: 'none',
        scrollTrigger: {
          trigger: scene,
          start: 'top 52%',
          end: 'bottom 52%',
          scrub: true,
          onUpdate: updateChapter,
          onRefresh: (trigger) => {
            chapterStarts = chapters.map((chapter) => chapter.offsetTop);
            updateChapter(trigger);
          },
        },
      });
    });

    return () => media.revert();
  }, { scope });
}

export function useItineraryMotion(
  scope: RefObject<HTMLOListElement | null>,
  tourId: string | undefined,
  setActiveStop: (index: number) => void,
) {
  useGSAP(() => {
    const list = scope.current;
    if (!list) return;

    const stops = [...list.querySelectorAll<HTMLLIElement>(':scope > li')];
    const markers = [...list.querySelectorAll<HTMLElement>('.itinerary-dot')];
    if (!markers.length) return;

    const media = gsap.matchMedia();
    media.add({ all: 'all', motion: '(prefers-reduced-motion: no-preference)' }, ({ conditions }) => {
      const markerEdge = () => 'center ' + Math.round(Math.max(window.innerHeight * 0.72, window.innerHeight - 230)) + 'px';

      if (conditions?.motion) {
        stops.slice(0, -1).forEach((stop, index) => {
          gsap.fromTo(stop, { '--stop-fill': 0 }, {
            '--stop-fill': 1,
            ease: 'none',
            scrollTrigger: {
              trigger: markers[index],
              endTrigger: markers[index + 1],
              start: markerEdge,
              end: markerEdge,
              scrub: true,
            },
          });
        });
      }

      let active = -2;
      const measureStops = () => {
        const firstTop = stops[0].offsetTop;
        return stops.map((stop) => stop.offsetTop - firstTop);
      };
      let positions = measureStops();

      const updateStops = (trigger: ScrollTrigger) => {
        const distance = trigger.scroll() - trigger.start;
        const next = positions.findIndex((position) => position > distance + 0.5);
        const current = (next === -1 ? stops.length : next) - 1;
        if (current === active) return;

        if (active >= 0) stops[active].removeAttribute('aria-current');
        active = current;
        if (active >= 0) stops[active].setAttribute('aria-current', 'step');
        stops.forEach((stop, index) => stop.toggleAttribute('data-reached', index < active));
        setActiveStop(Math.max(active, 0));
      };

      ScrollTrigger.create({
        trigger: markers[0],
        endTrigger: markers[markers.length - 1],
        start: markerEdge,
        end: markers.length > 1 ? markerEdge : 'bottom top',
        onUpdate: updateStops,
        onRefresh: (trigger) => {
          positions = measureStops();
          updateStops(trigger);
        },
      });

      return () => {
        stops.forEach((stop) => {
          stop.removeAttribute('aria-current');
          stop.removeAttribute('data-reached');
        });
      };
    });

    return () => media.revert();
  }, { scope, dependencies: [tourId, setActiveStop], revertOnUpdate: true });
}

export function useItineraryPhotoMotion(scope: RefObject<HTMLElement | null>, active: number, mobile: boolean) {
  const previous = useRef(active);

  useGSAP(() => {
    const outgoingIndex = previous.current;
    previous.current = active;
    if (outgoingIndex === active) return;

    const within = gsap.utils.selector(scope);
    const layers = within<HTMLElement>('[data-itinerary-photo]');
    const incoming = layers[active];
    const outgoing = layers[outgoingIndex];
    if (!incoming || !outgoing) return;

    const media = gsap.matchMedia();
    const viewport = mobile ? '(max-width: 760px)' : '(min-width: 761px)';
    media.add(viewport + ' and (prefers-reduced-motion: no-preference)', () => {
      gsap.set(outgoing, { opacity: 1 });
      gsap.timeline({ defaults: { ease: 'power2.out' } })
        .fromTo(incoming, { opacity: 0 }, { opacity: 1, duration: 0.52 }, 0)
        .fromTo(incoming.querySelector('img'), { scale: 1.045 }, { scale: 1, duration: 0.68 }, 0)
        .fromTo(within('figcaption'), { opacity: 0.4, y: 6 }, { opacity: 1, y: 0, duration: 0.34 }, 0.12)
        .set(outgoing, { clearProps: 'opacity' }, 0.52);
    });

    return () => media.revert();
  }, { scope, dependencies: [active, mobile], revertOnUpdate: true });
}
