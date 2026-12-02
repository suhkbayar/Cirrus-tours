import type { TourDTO } from '@cirrus/db/types';
import { IconBrandMessenger, IconBrandWhatsapp } from '@tabler/icons-react';
import { ArrowUpRight, MessageCircle, SendHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { useCatalog } from './catalog';
import { Page } from './TravelPages';
import { useSiteSettings, type SiteContact } from './lib/site-settings';
import { questions, regions } from './travel';

/** `to` is a site path, or a full https URL for WhatsApp and Messenger (opened in a new tab). */
type ChatLink = { label: string; to: string };
type Message = { id: number; from: 'guide' | 'you'; text: string; links?: ChatLink[] };

const storageKey = 'cirrus-chat';
const chatPath = '/chat';
const suggestions = ['When should I visit?', 'Show me the tours', 'What is a ger stay like?', 'Travel from Mongolia', 'Talk to a person'];
/**
 * WhatsApp and Messenger channels. The numbers come from the admin's Settings page (via useSiteSettings), with
 * VITE_WHATSAPP_NUMBER (international format, digits only, e.g. 97699112233) and VITE_MESSENGER_PAGE (the
 * Facebook page's username) as fallbacks. A channel with no value shows as "Coming soon".
 */
function buildChannels({ whatsappNumber, messengerPage }: SiteContact) {
  return [
    { id: 'whatsapp', label: 'WhatsApp', Icon: IconBrandWhatsapp, href: whatsappNumber && 'https://wa.me/' + whatsappNumber },
    { id: 'messenger', label: 'Messenger', Icon: IconBrandMessenger, href: messengerPage && 'https://m.me/' + encodeURIComponent(messengerPage) },
  ];
}
/** Chat replies that need a person point here; empty until the channels are configured. */
function buildPersonLinks(contact: SiteContact): ChatLink[] {
  return buildChannels(contact).flatMap(({ label, href }) => href ? [{ label: 'Message us on ' + label, to: href }] : []);
}
const plannerLink: ChatLink = { label: 'Open the trip planner', to: '/plan' };

const welcome: Message = {
  id: 0,
  from: 'guide',
  text: 'Sain baina uu! I’m the Cirrus Tours guide. Ask me about our tours, the best time to travel, ger stays or trips from Mongolia.',
};

/** Floating button in the bottom-right corner that opens the chat page. Hidden on the chat page itself. */
export function ChatButton() {
  const { pathname } = useLocation();
  if (pathname === chatPath) return null;

  return (
    <Link className="chat-fab" to={chatPath} aria-label="Chat with Cirrus Tours">
      <MessageCircle size={22} aria-hidden="true" />
      <span className="chat-fab-label">Chat</span>
      <span className="chat-fab-dot" aria-hidden="true" />
    </Link>
  );
}

function readMessages(): Message[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? '');
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch {
    // Nothing saved yet, or storage is unavailable.
  }
  return [welcome];
}

const has = (text: string, ...words: string[]) => words.some((word) => text.includes(word));

/** Answers from the site's own tour data. There is no live agent behind the chat yet. */
function reply(input: string, tours: TourDTO[], personLinks: ChatLink[]): Omit<Message, 'id' | 'from'> {
  const text = input.toLowerCase();
  const tour = tours.find((entry) => text.includes(entry.name.toLowerCase()) || text.includes(entry.id.replace(/-/g, ' ')));
  if (tour) {
    return {
      text: `${tour.name} is a ${tour.days}-day ${tour.type.toLowerCase()} (${tour.timing.toLowerCase()}). ${tour.introduction}`,
      links: [{ label: 'View the itinerary', to: '/tours/' + tour.id }, { label: 'Plan this trip', to: '/plan?tour=' + tour.id }],
    };
  }
  const region = regions.find((entry) => has(text, entry.id, entry.name.toLowerCase()));
  if (region) {
    const matching = tours.filter((entry) => entry.region === region.id);
    return {
      text: `${region.name} (${region.location}): ${region.description} Tours here: ${matching.map((entry) => `${entry.name} (${entry.days} days)`).join(', ')}.`,
      links: [{ label: `See ${region.name} tours`, to: '/tours?region=' + region.id }],
    };
  }
  if (has(text, 'when', 'season', 'best time', 'weather', 'summer', 'winter', 'naadam')) return { text: questions[0].answer, links: [{ label: 'Browse tours by season', to: '/tours' }] };
  if (/\bgers?\b/.test(text) || has(text, 'yurt', 'stay', 'accommodation')) return { text: questions[2].answer, links: [{ label: 'A Night on the Steppe', to: '/tours/steppe-and-ger-stay' }] };
  if (has(text, 'outbound', 'from mongolia', 'abroad', 'another country')) return { text: questions[3].answer, links: [{ label: 'Plan an outbound trip', to: '/plan?direction=outbound' }] };
  if (has(text, 'gift', 'present')) return { text: 'You can gift a journey: pick a tour and prepare a trip brief to share with someone you’d love to travel with.', links: [{ label: 'Gift a journey', to: '/gift' }] };
  if (has(text, 'person', 'human', 'agent', 'someone', 'contact', 'call', 'phone', 'whatsapp', 'messenger', 'facebook')) {
    return personLinks.length > 0
      ? { text: 'Of course. Message our team on WhatsApp or Messenger and a person will reply.', links: personLinks }
      : { text: 'WhatsApp and Messenger chat with our team is coming soon. For now, describe your plans in the trip planner.', links: [plannerLink] };
  }
  if (has(text, 'price', 'cost', 'how much', 'budget', 'book', 'private', 'custom')) {
    return {
      text: `${questions[1].answer} Prices depend on dates, group size and route, so include them in your brief${personLinks.length > 0 ? ' or ask our team directly' : ''}.`,
      links: [plannerLink, ...personLinks],
    };
  }
  if (has(text, 'tour', 'trip', 'itinerar', 'route')) {
    return { text: 'Our suggested journeys: ' + tours.map((entry) => `${entry.name} (${entry.days} days)`).join(', ') + '.', links: [{ label: 'See all tours', to: '/tours' }] };
  }
  if (/\b(hello|hi|hey|sain)\b/.test(text)) return { text: 'Hello! What kind of trip are you thinking about?' };
  if (has(text, 'thank')) return { text: 'You’re welcome. Have a great journey!' };
  return personLinks.length > 0 ? {
    text: 'I’m not sure about that one, but our team can help. Message us on WhatsApp or Messenger, or describe your plans in the trip planner.',
    links: [...personLinks, plannerLink],
  } : {
    text: 'I’m not sure about that one. The trip planner lets you describe your plans in detail and send them to our team.',
    links: [plannerLink],
  };
}

/** WhatsApp and Messenger buttons; shown as "Coming soon" until they are set in the admin (or the env variables). */
function ChannelLinks({ compact = false }: { compact?: boolean }) {
  const channels = buildChannels(useSiteSettings());
  const iconSize = compact ? 18 : 22;
  return (
    <div className={'chat-channel-list' + (compact ? ' chat-channel-list--compact' : '')}>
      {channels.map(({ id, label, Icon, href }) => href ? (
        <a key={id} className={'chat-channel chat-channel--' + id} href={href} target="_blank" rel="noopener noreferrer">
          <Icon size={iconSize} aria-hidden="true" /> {label} {!compact && <ArrowUpRight size={16} aria-hidden="true" />}
        </a>
      ) : (
        <span key={id} className={'chat-channel chat-channel--' + id} aria-disabled="true">
          <Icon size={iconSize} aria-hidden="true" /> {label} <small>{compact ? 'Soon' : 'Coming soon'}</small>
        </span>
      ))}
    </div>
  );
}

export function ChatPage() {
  const { tours } = useCatalog();
  const [messages, setMessages] = useState(readMessages);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const log = useRef<HTMLOListElement>(null);
  const timer = useRef(0);
  const personLinks = buildPersonLinks(useSiteSettings());

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages));
    } catch {
      // The conversation then lasts for this page view only.
    }
    log.current?.lastElementChild?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages, typing]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function send(text: string) {
    const value = text.trim();
    if (!value || typing) return;
    setMessages((current) => [...current, { id: Date.now(), from: 'you', text: value }]);
    setDraft('');
    setTyping(true);
    timer.current = window.setTimeout(() => {
      setMessages((current) => [...current, { id: Date.now(), from: 'guide', ...reply(value, tours, personLinks) }]);
      setTyping(false);
    }, 650);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(draft);
  }

  return (
    <Page title="Chat">
      <section className="shell chat-page" aria-labelledby="chat-heading">
        <div className="chat-heading">
          <p className="eyebrow"><span className="diamond" /> Chat</p>
          <h1 id="chat-heading">Ask us anything.</h1>
        </div>
        {/* On phones the side card sits below the fold, so a compact bar above the chat takes its place. */}
        <div className="chat-quick" role="group" aria-label="Talk to a person">
          <span>Talk to a person</span>
          <ChannelLinks compact />
        </div>
        <div className="chat-panel">
          <ol ref={log} className="chat-log" role="log" aria-live="polite" aria-label="Conversation">
            {messages.map((message) => (
              <li key={message.id} className={'chat-message chat-message--' + message.from}>
                <p>{message.text}</p>
                {message.links && (
                  <div className="chat-links">
                    {message.links.map((link) => /^https?:/.test(link.to) ? (
                      <a key={link.to} href={link.to} target="_blank" rel="noopener noreferrer">{link.label} <ArrowUpRight size={14} aria-hidden="true" /></a>
                    ) : (
                      <Link key={link.to} to={link.to}>{link.label} <ArrowUpRight size={14} aria-hidden="true" /></Link>
                    ))}
                  </div>
                )}
              </li>
            ))}
            {typing && <li className="chat-message chat-message--guide chat-typing" aria-label="Typing"><i /><i /><i /></li>}
          </ol>
          <div className="chat-suggestions">
            {suggestions.map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => send(suggestion)} disabled={typing}>{suggestion}</button>
            ))}
          </div>
          <form className="chat-form" onSubmit={onSubmit}>
            <label className="visually-hidden" htmlFor="chat-input">Your message</label>
            <input id="chat-input" type="text" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Type a message…" maxLength={500} autoComplete="off" autoFocus />
            <button type="submit" className="chat-send" aria-label="Send message" disabled={!draft.trim() || typing}>
              <SendHorizontal size={19} aria-hidden="true" />
            </button>
          </form>
        </div>
        <aside className="chat-channels" aria-labelledby="chat-channels-heading">
          <h2 id="chat-channels-heading">Prefer to talk to a person?</h2>
          <p>You can also message our team directly on WhatsApp or Facebook Messenger. Send your dates and ideas, and we’ll help you shape the trip.</p>
          <ChannelLinks />
        </aside>
      </section>
    </Page>
  );
}
