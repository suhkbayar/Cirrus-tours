import { Route, Routes } from 'react-router';
import { AboutPage } from './About';
import BackgroundMusic from './BackgroundMusic';
import { ChatButton, ChatPage } from './Chat';
import { CheckoutPage } from './Checkout';
import { marketplaceEnabled } from './features';
import Home from './Home';
import { CancellationPage, PrivacyPage, TermsPage } from './Legal';
import { MarketplacePage } from './Marketplace';
import { RoutePosition } from './Site';
import { PlannerPage } from './Planner';
import { GiftPage, NotFoundPage, TourDetailPage, ToursPage } from './TravelPages';

export default function App() {
  return (
    <>
      <RoutePosition />
      <BackgroundMusic />
      <ChatButton />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/tours" element={<ToursPage />} />
        <Route path="/tours/:tourId" element={<TourDetailPage />} />
        {marketplaceEnabled && <Route path="/marketplace" element={<MarketplacePage />} />}
        {marketplaceEnabled && <Route path="/marketplace/checkout" element={<CheckoutPage />} />}
        <Route path="/plan" element={<PlannerPage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/gift" element={<GiftPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/cancellation-policy" element={<CancellationPage />} />
        {/* A new route also needs a rewrite in vercel.json, or production answers it with the 404 page. */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
