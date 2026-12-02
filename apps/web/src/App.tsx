import { Route, Routes } from 'react-router';
import { AboutPage } from './About';
import BackgroundMusic from './BackgroundMusic';
import BookingPulseToast from './BookingPulse';
import { ChatButton, ChatPage } from './Chat';
import { CheckoutPage } from './Checkout';
import Home from './Home';
import { MarketplacePage } from './Marketplace';
import { RoutePosition } from './Site';
import { PlannerPage } from './Planner';
import { CreditsPage, GiftPage, NotFoundPage, TourDetailPage, ToursPage } from './TravelPages';

export default function App() {
  return (
    <>
      <RoutePosition />
      <BackgroundMusic />
      <ChatButton />
      <BookingPulseToast />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/tours" element={<ToursPage />} />
        <Route path="/tours/:tourId" element={<TourDetailPage />} />
        <Route path="/marketplace" element={<MarketplacePage />} />
        <Route path="/marketplace/checkout" element={<CheckoutPage />} />
        <Route path="/plan" element={<PlannerPage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/gift" element={<GiftPage />} />
        <Route path="/photo-credits" element={<CreditsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
