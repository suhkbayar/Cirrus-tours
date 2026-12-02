import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

const fullFrame = 'inset(0% 0% 0% 0%)';

/** Story chapter photo transitions, used in turn by chapter position (the chapters are tours from the admin). */
const storyMotion: { mask: string; from: gsap.TweenVars; to?: gsap.TweenVars; duration: number }[] = [
  { mask: 'inset(0% 90% 0% 0%)', from: { scale: 1.14, xPercent: -5 }, duration: 0.85 },
  { mask: 'inset(18% 0% 0% 0%)', from: { scale: 1.10, yPercent: 4 }, duration: 0.72 },
  { mask: fullFrame, from: { scale: 1 }, to: { scale: 1.09, transformOrigin: '50% 50%' }, duration: 0.96 },
  { mask: 'inset(0% 0% 0% 75%)', from: { scale: 1.13, xPercent: 5 }, duration: 0.48 },
  { mask: 'inset(0% 0% 36% 0%)', from: { scale: 1.13, yPercent: -4 }, duration: 0.8 },
];
const storyTheme = (index: number) => storyMotion[index % storyMotion.length];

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

const hiddenRight = 'inset(0% 0% 0% 100%)';

// Where a featured card sits relative to the active one: 0 is active. Later cards wait off to the
// right and the card just passed (-1) stays tucked behind on the left. (Phones get FeaturedReels.)
function featuredCardPlace(offset: number): gsap.TweenVars {
  if (offset >= 0) return { xPercent: offset * 112, scale: offset ? 0.9 : 1, autoAlpha: 1, '--dim': offset ? 0.3 : 0 };
  if (offset === -1) return { xPercent: -38, scale: 0.78, autoAlpha: 1, '--dim': 0.55 };
  return { xPercent: -56, scale: 0.62, autoAlpha: 0, '--dim': 0.75 };
}

// Must match the pinned-layout media query in index.css. Short screens (landscape phones) and
// reduced motion get the swipeable card row instead.
const featuredPinned = '(prefers-reduced-motion: no-preference) and (min-height: 560px)';

// How far the page scrolls (in viewport heights) to move from one featured card to the next.
const featuredScrollPerCard = 1.6;

/**
 * Turns the page scroll through the featured tours section into a card carousel: GSAP pins the
 * section, each step moves the cards on, wipes in the next backdrop photo and swaps the tour copy,
 * and the scroll snaps to the nearest card. Wide screens only; phones get FeaturedReels instead.
 *
 * Returns a function that jumps to a card, by scrolling the page or, in the swipeable row, the row.
 */
export function useFeaturedMotion(scope: RefObject<HTMLElement | null>, setActive: (index: number) => void) {
  const pin = useRef<ScrollTrigger | undefined>(undefined);

  useGSAP(() => {
    const section = scope.current;
    const within = gsap.utils.selector(scope);
    const slides = within<HTMLElement>('[data-featured-card]');
    const layers = within<HTMLElement>('[data-featured-bg]');
    const details = within<HTMLElement>('[data-featured-detail]');
    const progress = within<HTMLElement>('[data-featured-progress]')[0];
    const steps = slides.length - 1;
    if (!section || steps < 1) return;

    const media = gsap.matchMedia();
    media.add(featuredPinned, () => {
      slides.forEach((slide, index) => gsap.set(slide, { zIndex: index + 1, transformOrigin: '0% 50%', ...featuredCardPlace(index) }));
      gsap.set(layers.slice(1), { clipPath: hiddenRight });
      gsap.set(details.slice(1), { autoAlpha: 0, y: 28 });

      const timeline = gsap.timeline({ defaults: { duration: 1, ease: 'power2.inOut' } })
        .fromTo(progress, { scaleX: 1 / slides.length }, { scaleX: 1, duration: steps, ease: 'none' }, 0);

      for (let step = 0; step < steps; step++) {
        const next = step + 1;
        slides.forEach((slide, index) => timeline.to(slide, featuredCardPlace(index - next), step));
        timeline
          .to(layers[next], { clipPath: fullFrame }, step)
          .fromTo(layers[next].querySelector('img'), { scale: 1.18, xPercent: 5 }, { scale: 1, xPercent: 0, ease: 'power2.out' }, step)
          .to(layers[step].querySelector('img'), { scale: 1.08, xPercent: -4, ease: 'power1.in' }, step)
          .to(details[step], { autoAlpha: 0, y: -28, duration: 0.4, ease: 'power2.in' }, step)
          .to(details[next], { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out' }, step + 0.5);
      }

      pin.current = ScrollTrigger.create({
        animation: timeline,
        trigger: section,
        start: 'top top',
        end: () => '+=' + Math.round(window.innerHeight * steps * featuredScrollPerCard),
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        refreshPriority: 1,
        invalidateOnRefresh: true,
        // Snap to the nearest card. Not directional (GSAP's default), which jumps to the next card after
        // any small wheel turn, and no inertia, which lets a quick flick skip a card.
        snap: { snapTo: 1 / steps, directional: false, inertia: false, duration: { min: 0.3, max: 0.9 }, delay: 0.1, ease: 'power2.inOut' },
        onUpdate: (self) => setActive(Math.round(self.progress * steps)),
      });

      return () => { pin.current = undefined; };
    });

    return () => media.revert();
  }, { scope });

  return useCallback((index: number) => {
    const trigger = pin.current;
    const slides = scope.current?.querySelectorAll<HTMLElement>('[data-featured-card]');
    if (!slides?.length) return;

    if (trigger) {
      const steps = Math.max(slides.length - 1, 1);
      window.scrollTo({ top: trigger.start + (trigger.end - trigger.start) * index / steps, behavior: 'smooth' });
      return;
    }
    // Measured from the first slide so the row's edge padding is not counted.
    slides[0].parentElement?.scrollTo({ left: slides[index].offsetLeft - slides[0].offsetLeft, behavior: 'smooth' });
  }, [scope]);
}

// A full-bleed section drawn as a rounded panel, inset from the screen edges.
const panelFrame = 'inset(0% 4% 0% 4% round 36px)';
const bleedFrame = 'inset(0% 0% 0% 0% round 0px)';

/**
 * Scroll-linked hand-offs between the home sections. Only clip-path, opacity and transforms on
 * inner elements are animated, so the positions the other ScrollTriggers measure stay put.
 */
function sectionTransitions(within: (selector: string) => HTMLElement[], hero: HTMLElement | undefined) {
  // Wide screens render `.featured`, phones `.reels` (see FeaturedReels in Home.tsx).
  const featured = within('.featured, .reels')[0];

  // Hero → featured: the hero holds still and drifts back while the featured section slides over it,
  // its backdrop (the whole section, for reels) opening out from a rounded panel to the full screen.
  if (hero && featured) {
    const frame = featured.querySelector('.featured-backdrop') ?? featured;
    const content = featured.querySelector('.featured-inner');
    gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: hero,
        // A hero taller than the screen is held once its bottom edge is in view; a shorter one at once.
        start: () => (hero.offsetHeight > window.innerHeight ? 'bottom bottom' : 'top top'),
        end: 'bottom top',
        pin: true,
        pinSpacing: false,
        scrub: true,
        invalidateOnRefresh: true,
      },
    })
      .to(hero.querySelector('[data-hero-photo]'), { scale: 1.12 }, 0)
      .to(hero.querySelector('.hero-inner'), { yPercent: -10, scale: 0.96, autoAlpha: 0, ease: 'power1.in' }, 0);

    const arrive = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: featured, start: 'top bottom', end: 'top top', scrub: true },
    })
      .fromTo(frame, { clipPath: panelFrame }, { clipPath: bleedFrame }, 0);

    if (content) {
      arrive.from(content, { y: 90, autoAlpha: 0.2, ease: 'power2.out' }, 0);

      // Featured → next section: once unpinned, its content lifts away and fades as it leaves.
      gsap.to(content, {
        y: -80,
        autoAlpha: 0,
        ease: 'power1.in',
        immediateRender: false,
        scrollTrigger: { trigger: featured, start: 'bottom 75%', end: 'bottom top', scrub: true },
      });
    }
  }

  // New Year: the gift cards start stacked and fan out as they scroll into view. The fanned
  // offsets live in CSS (translate/rotate/scale); these values cancel them at the start.
  const [backCard] = within('[data-gift-card="back"]');
  const [frontCard] = within('[data-gift-card="front"]');
  if (backCard && frontCard) {
    gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: backCard.parentElement, start: 'top 95%', end: 'top 40%', scrub: true },
    })
      .from(backCard, { xPercent: 9, yPercent: 12, rotation: 8, scale: 1.087 }, 0)
      .from(frontCard, { rotation: -3, y: 28 }, 0);
  }

  // Stories: the dark section opens out from a rounded panel as it arrives and closes back as it leaves.
  const stories = within('.stories')[0];
  if (stories) {
    gsap.fromTo(stories, { clipPath: panelFrame }, {
      clipPath: bleedFrame, ease: 'none',
      scrollTrigger: { trigger: stories, start: 'top bottom', end: 'top top', scrub: true },
    });
    gsap.to(stories, {
      clipPath: panelFrame, ease: 'none', immediateRender: false,
      scrollTrigger: { trigger: stories, start: 'bottom 70%', end: 'bottom top', scrub: true },
    });
  }
}

/**
 * `reels` is which featured layout is mounted and `storyKey` names the story chapters shown; a change to either
 * rebuilds the scroll triggers.
 */
export function useHomeMotion(scope: RefObject<HTMLDivElement | null>, setChapter: (index: number) => void, reels: boolean, storyKey: string) {
  useGSAP(() => {
    const media = gsap.matchMedia();
    const within = gsap.utils.selector(scope);
    const chapters = within<HTMLElement>('[data-chapter]');
    const hero = within<HTMLElement>('.hero')[0];

    media.add('(prefers-reduced-motion: no-preference)', () => {
      sectionTransitions(within, hero);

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

      for (const [index, chapter] of chapters.entries()) {
        gsap.fromTo(chapter.querySelectorAll('.story-chapter-copy > :not(a)'), { y: 17, opacity: 0 }, {
          y: 0, opacity: 1, duration: storyTheme(index).duration * 0.78,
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
      if (!scene || layers.length === 0) return;
      let active = -1;
      let transition: gsap.core.Timeline | undefined;
      let chapterStarts = chapters.map((chapter) => chapter.offsetTop);

      gsap.set(layers.slice(1), { opacity: 0 });
      const swap = context.add('showStory', (index: number) => {
        if (index === active) return;
        transition?.progress(1).kill();
        const outgoing = layers[active];
        const incoming = layers[index];
        const theme = storyTheme(index);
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
      gsap.fromTo(layers[0], { clipPath: storyTheme(0).mask }, {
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
  }, { scope, dependencies: [reels, storyKey], revertOnUpdate: true });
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

/**
 * Home review carousel. On each slide the incoming photo settles from a slight zoom, the quote rises in line by
 * line and the rest follows; the active progress segment fills over `seconds`, then `onDone` advances. `playing`
 * pauses and resumes that fill. With reduced motion nothing animates and nothing advances on its own.
 */
export function useReviewCarouselMotion(
  scope: RefObject<HTMLElement | null>,
  active: number,
  slideCount: number,
  playing: boolean,
  seconds: number,
  onDone: () => void,
) {
  const progress = useRef<gsap.core.Tween | null>(null);
  const revealed = useRef(false);
  const latest = useRef({ playing, onDone });
  useLayoutEffect(() => {
    latest.current = { playing, onDone };
  });

  useGSAP(() => {
    const within = gsap.utils.selector(scope);
    const media = gsap.matchMedia();

    media.add('(prefers-reduced-motion: no-preference)', () => {
      // The first slide plays its entrance when the section scrolls into view; later slides play on change.
      const intro = gsap.timeline({
        scrollTrigger: revealed.current ? undefined : { trigger: scope.current, start: 'top 72%', once: true },
        onStart: () => {
          revealed.current = true;
        },
      });

      const photo = within<HTMLElement>('[data-review-photo]')[active];
      if (photo) intro.fromTo(photo, { scale: 1.12 }, { scale: 1, duration: 1.8, ease: 'power2.out' }, 0);

      const quote = within<HTMLElement>('[data-review-quote]')[0];
      if (quote) {
        // Split once and restore the plain text afterwards, so later resizes reflow it normally.
        const split = SplitText.create(quote, { type: 'lines', mask: 'lines' });
        intro.from(split.lines, { yPercent: 110, duration: 0.95, ease: 'expo.out', stagger: 0.07, onComplete: () => split.revert() }, 0.05);
      }

      const parts = within('[data-review-part]');
      if (parts.length) {
        intro.from(parts, { y: 22, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.1, clearProps: 'opacity,transform' }, 0.15);
      }

      const bar = within<HTMLElement>('[data-review-progress][aria-current="true"] span')[0];
      if (bar && slideCount > 1) {
        progress.current = gsap.fromTo(bar, { scaleX: 0 }, {
          scaleX: 1,
          duration: seconds,
          ease: 'none',
          paused: !latest.current.playing,
          onComplete: () => latest.current.onDone(),
        });
      }
      return () => {
        progress.current = null;
      };
    });

    return () => media.revert();
  }, { scope, dependencies: [active, slideCount, seconds], revertOnUpdate: true });

  useEffect(() => {
    progress.current?.paused(!playing);
  }, [playing]);
}

/**
 * Hand-off from the home review carousel to the trip callout right after it: the carousel holds in place (pinned,
 * from its top, or from its bottom when it is taller than the screen) while the callout slides up over it, and
 * the covered carousel shrinks back and dims. Rounded top corners on the callout straighten as it arrives.
 */
export function useStackedHandoff(scope: RefObject<HTMLElement | null>) {
  useGSAP(() => {
    const stage = scope.current;
    const next = stage?.nextElementSibling;
    if (!stage || !(next instanceof HTMLElement) || !next.classList.contains('trip-callout')) return;

    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      ScrollTrigger.create({
        trigger: stage,
        start: () => (stage.offsetHeight > window.innerHeight ? 'bottom bottom' : 'top top'),
        endTrigger: next,
        end: 'top top',
        pin: true,
        pinSpacing: false,
        invalidateOnRefresh: true,
      });

      const covered = { trigger: next, start: 'top bottom', end: 'top top', scrub: true } as const;
      gsap.fromTo(stage.children, { scale: 1, opacity: 1 }, {
        scale: 0.9,
        opacity: 0.25,
        transformOrigin: '50% 30%',
        ease: 'none',
        scrollTrigger: covered,
      });
      gsap.fromTo(next, { borderTopLeftRadius: 36, borderTopRightRadius: 36 }, {
        borderTopLeftRadius: 0,
        borderTopRightRadius: 0,
        ease: 'none',
        scrollTrigger: covered,
      });

      // The carousel mounts after the page's other triggers were measured, so re-measure them. Not synchronously:
      // a refresh inside this setup undid the home story scene's initial layer state (every photo stayed visible).
      const frame = requestAnimationFrame(() => ScrollTrigger.refresh());
      return () => cancelAnimationFrame(frame);
    });

    return () => media.revert();
  }, { scope });
}

