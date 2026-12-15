import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import SyncFrameUrl from '@/routes/SyncFrameUrl';
import App from './App';
import '@/styles/global.css';

/*
 * 데스크톱(넓은 화면)에서는 휴대폰 크기 액자(iframe) 안에서 앱을 연다 (Issue #132).
 * 크롬 기기 모드와 같은 원리라 하단바·바텀시트·팝업까지 휴대폰 폭으로 보인다. 휴대폰에서는 그대로.
 * 카카오 로그인 시작(/login?oauth=start)은 로그인 화면이 바깥 창에서 열므로 액자에 넣지 않는다.
 */
const FRAME_ID = 'mapiko-desktop-frame';
const DESKTOP_MIN_WIDTH = 600;
const needsFrame =
  window.top === window &&
  window.innerWidth >= DESKTOP_MIN_WIDTH &&
  new URLSearchParams(window.location.search).get('oauth') !== 'start';
const inDesktopFrame = window.frameElement?.id === FRAME_ID;

/* 창 크기가 기준을 넘나들면(예: 크롬 기기 모드 켜고 끄기) 다시 열어 액자 여부를 새로 정한다 */
if (window.top === window) {
  window
    .matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`)
    .addEventListener('change', () => window.location.reload());
}

if (needsFrame) {
  const frame = document.createElement('iframe');
  frame.id = FRAME_ID;
  frame.title = 'MAPIKO';
  frame.src = window.location.href;
  frame.allow = 'camera; geolocation';
  document.body.classList.add('desktop-frame');
  document.body.replaceChildren(frame);
} else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter basename={import.meta.env.VITE_ROUTER_BASE ?? import.meta.env.BASE_URL}>
        {inDesktopFrame && <SyncFrameUrl />}
        <App />
      </BrowserRouter>
    </StrictMode>,
  );
}
