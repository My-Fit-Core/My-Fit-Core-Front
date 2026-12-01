import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from '@/components/layout/AppLayout';
import MainLayout from '@/components/layout/MainLayout';
import CalendarPage from '@/pages/calendar/CalendarPage';
import ClosetPage from '@/pages/closet/ClosetPage';
import FeedPage from '@/pages/feed/FeedPage';
import HomePage from '@/pages/home/HomePage';
import LoginPage from '@/pages/login/LoginPage';
import ArchivePage from '@/pages/mypage/ArchivePage';
import MyPage from '@/pages/mypage/MyPage';
import MyStylesPage from '@/pages/mypage/MyStylesPage';
import NotificationsPage from '@/pages/mypage/NotificationsPage';
import ProfilePage from '@/pages/mypage/ProfilePage';
import OnboardingPage from '@/pages/onboarding/OnboardingPage';
import NotFoundPage from '@/pages/NotFoundPage';
import StyleMixerPage from '@/pages/stylemixer/StyleMixerPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/home" replace />} />

      {/* 헤더·NavBar 없음 */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />

      {/* 헤더 있음 (AppLayout: 헤더 + 좌우 여백 20) */}
      <Route element={<AppLayout />}>
        {/* NavBar 없음: 마이페이지(+하위 화면), 옷장 하위 화면
            (선택한 사진 확인, AI 의류 분석, 의류 검출 결과 검수, 의류 상세 정보, 의류 정보 수정)은 여기에 추가 */}
        <Route path="/mypage" element={<MyPage />} />
        <Route path="/mypage/profile" element={<ProfilePage />} />
        <Route path="/mypage/styles" element={<MyStylesPage />} />
        <Route path="/mypage/notifications" element={<NotificationsPage />} />
        <Route path="/mypage/likes" element={<ArchivePage kind="likes" />} />
        <Route path="/mypage/posts" element={<ArchivePage kind="posts" />} />

        {/* NavBar 있음 (MainLayout: + NavBar + 아래 여백 90) */}
        <Route element={<MainLayout />}>
          <Route path="/home" element={<HomePage />} />
          <Route path="/closet" element={<ClosetPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/stylemixer" element={<StyleMixerPage />} />
          <Route path="/feed" element={<FeedPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
