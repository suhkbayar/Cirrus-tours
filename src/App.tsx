import { Route, Routes } from 'react-router';
import BackgroundMusic from './BackgroundMusic';
import Home from './Home';
import { RoutePosition } from './Site';
import { CreditsPage, GiftPage, NotFoundPage, PlannerPage, TourDetailPage, ToursPage } from './TravelPages';

export default function App() {
  return (
    <>
      <RoutePosition />
      <BackgroundMusic />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/tours" element={<ToursPage />} />
        <Route path="/tours/:tourId" element={<TourDetailPage />} />
        <Route path="/plan" element={<PlannerPage />} />
        <Route path="/gift" element={<GiftPage />} />
        <Route path="/photo-credits" element={<CreditsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
