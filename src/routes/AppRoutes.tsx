import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import CalendarPage from '@/pages/calendar/CalendarPage';
import ClosetAddPage from '@/pages/closet/ClosetAddPage';
import ClosetDetailPage from '@/pages/closet/ClosetDetailPage';
import ClosetEditPage from '@/pages/closet/ClosetEditPage';
import ClosetPage from '@/pages/closet/ClosetPage';
import ClosetRegistrationLayout from '@/pages/closet/ClosetRegistrationLayout';
import ClosetReviewPage from '@/pages/closet/ClosetReviewPage';
import FeedPage from '@/pages/feed/FeedPage';
import HomePage from '@/pages/home/HomePage';
import LoginPage from '@/pages/login/LoginPage';
import MyPage from '@/pages/mypage/MyPage';
import OnboardingPage from '@/pages/onboarding/OnboardingPage';
import NotFoundPage from '@/pages/NotFoundPage';

const ClosetComponentsPreviewPage = import.meta.env.DEV
  ? lazy(() => import('@/pages/closet/ClosetComponentsPreviewPage'))
  : null;

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/home" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/home" element={<HomePage />} />
      <Route path="/closet" element={<ClosetPage />} />
      {ClosetComponentsPreviewPage && (
        <Route
          path="/dev/closet-components"
          element={
            <Suspense fallback={null}>
              <ClosetComponentsPreviewPage />
            </Suspense>
          }
        />
      )}
      <Route element={<ClosetRegistrationLayout />}>
        <Route path="/closet/add" element={<ClosetAddPage />} />
        <Route path="/closet/review" element={<ClosetReviewPage />} />
      </Route>
      <Route path="/closet/:itemId" element={<ClosetDetailPage />} />
      <Route path="/closet/:itemId/edit" element={<ClosetEditPage />} />
      <Route path="/calendar" element={<CalendarPage />} />
      <Route path="/feed" element={<FeedPage />} />
      <Route path="/mypage" element={<MyPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
