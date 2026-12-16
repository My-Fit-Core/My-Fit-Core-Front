import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from '@/components/layout/AppLayout';
import MainLayout from '@/components/layout/MainLayout';
import CalendarDayPage from '@/pages/calendar/CalendarDayPage';
import CalendarPage from '@/pages/calendar/CalendarPage';
import CalendarRecordPage from '@/pages/calendar/CalendarRecordPage';
import ClosetAddPage from '@/pages/closet/ClosetAddPage';
import ClosetDetailPage from '@/pages/closet/ClosetDetailPage';
import ClosetEditPage from '@/pages/closet/ClosetEditPage';
import ClosetPage from '@/pages/closet/ClosetPage';
import ClosetRegistrationLayout from '@/pages/closet/ClosetRegistrationLayout';
import ClosetReviewPage from '@/pages/closet/ClosetReviewPage';
import FeedPage from '@/pages/feed/FeedPage';
import FeedPostPage from '@/pages/feed/FeedPostPage';
import FeedUploadPage from '@/pages/feed/FeedUploadPage';
import FollowWearPage from '@/pages/feed/FollowWearPage';
import HomePage from '@/pages/home/HomePage';
import LoginPage from '@/pages/login/LoginPage';
import ArchivePage from '@/pages/mypage/ArchivePage';
import MyPage from '@/pages/mypage/MyPage';
import MyStylesPage from '@/pages/mypage/MyStylesPage';
import ProfileEditPage from '@/pages/mypage/ProfileEditPage';
import ProfilePage from '@/pages/mypage/ProfilePage';
import SocialLinksPage from '@/pages/mypage/SocialLinksPage';
import StatisticsReportPage from '@/pages/mypage/StatisticsReportPage';
import OnboardingPage from '@/pages/onboarding/OnboardingPage';
import SplashPage from '@/pages/splash/SplashPage';
import NotFoundPage from '@/pages/NotFoundPage';
import FolderCreatePage from '@/pages/stylemixer/FolderCreatePage';
import FolderDetailPage from '@/pages/stylemixer/FolderDetailPage';
import FolderEditPage from '@/pages/stylemixer/FolderEditPage';
import OutfitPickPage from '@/pages/stylemixer/OutfitPickPage';
import StyleMixerPage from '@/pages/stylemixer/StyleMixerPage';

import '@/styles/entry.css';

const ClosetComponentsPreviewPage = import.meta.env.DEV
  ? lazy(() => import('@/pages/closet/ClosetComponentsPreviewPage'))
  : null;

export function AppRoutes() {
  return (
    <Routes>
      {/* 헤더·NavBar 없음 */}
      <Route path="/" element={<SplashPage />} />
      <Route path="/splash" element={<SplashPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />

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

      {/* 헤더 있음 (AppLayout: 헤더 + 좌우 여백 20) */}
      <Route element={<AppLayout />}>
        {/* NavBar 없음: 마이페이지(+하위 화면), 옷장 하위 화면
            (선택한 사진 확인, AI 의류 분석, 의류 검출 결과 검수, 의류 상세 정보, 의류 정보 수정)은 여기에 추가 */}
        <Route path="/mypage" element={<MyPage />} />
        <Route path="/mypage/profile" element={<ProfilePage />} />
        <Route path="/mypage/profile/edit" element={<ProfileEditPage />} />
        <Route path="/mypage/social-links" element={<SocialLinksPage />} />
        <Route path="/mypage/styles" element={<MyStylesPage />} />
        <Route path="/mypage/notifications" element={<Navigate to="/mypage" replace />} />
        <Route path="/mypage/likes" element={<ArchivePage kind="likes" />} />
        <Route path="/mypage/posts" element={<ArchivePage kind="posts" />} />
        <Route path="/mypage/statistics" element={<StatisticsReportPage />} />
        <Route path="/stylemixer/folders/:folderId/pick" element={<OutfitPickPage />} />

        <Route element={<ClosetRegistrationLayout />}>
          <Route element={<MainLayout />}>
            <Route path="/closet" element={<ClosetPage />} />
          </Route>
          <Route path="/closet/add" element={<ClosetAddPage />} />
          <Route path="/closet/review" element={<ClosetReviewPage />} />
        </Route>
        <Route path="/closet/:itemId" element={<ClosetDetailPage />} />
        <Route path="/closet/:itemId/edit" element={<ClosetEditPage />} />

        {/* NavBar 있음 (MainLayout: + NavBar + 아래 여백 90) */}
        <Route element={<MainLayout />}>
          <Route path="/home" element={<HomePage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/calendar/:date" element={<CalendarDayPage />} />
          <Route path="/calendar/:date/edit" element={<CalendarRecordPage />} />
          <Route path="/stylemixer" element={<StyleMixerPage />} />
          <Route path="/stylemixer/folders/new" element={<FolderCreatePage />} />
          <Route path="/stylemixer/folders/:folderId" element={<FolderDetailPage />} />
          <Route path="/stylemixer/folders/:folderId/edit" element={<FolderEditPage />} />
          <Route path="/feed" element={<FeedPage />} />
          <Route path="/feed/new" element={<FeedUploadPage />} />
          <Route path="/feed/:postId" element={<FeedPostPage />} />
          <Route path="/feed/:postId/follow" element={<FollowWearPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
