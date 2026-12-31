// 앱 정보와 바깥 주소 (업데이트, 이슈·토론)
import { Capacitor } from '@capacitor/core';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0-dev';
/** 릴리스를 가져오는 저장소. 공개 저장소라 로그인 없이 읽을 수 있다 (Kreate와 같은 방식) */
export const REPO = 'MinaryHub/ezBoard';
export const REPO_URL = `https://github.com/${REPO}`;
/** 웹 앱 공개 주소 (데스크톱 file:// 및 안드로이드 https://localhost/ 에서 공유 링크 생성 기준) */
export const WEB_APP_URL = 'https://ezboard-contact.vercel.app/';
/** 버그 신고·기능 제안 (GitHub Issues) 및 질문·토론 (GitHub Discussions) */
export const ISSUES_URL = `${REPO_URL}/issues`;
export const DISCUSSIONS_URL = `${REPO_URL}/discussions`;

/** 외부 공유 링크의 기준 URL (데스크톱/안드로이드에서는 공개 웹 앱 주소 사용) */
export function shareBaseUrl(): string {
  if (typeof window === 'undefined') return WEB_APP_URL;
  if (Capacitor.isNativePlatform() || window.location.protocol === 'file:') return WEB_APP_URL;
  return window.location.href.split('#')[0];
}

/**
 * 안드로이드에서 CapacitorHttp 패치가 window.fetch의 SSE 스트리밍·AbortSignal을
 * 가로채 버퍼링하는 문제를 피하기 위해 브라우저 네이티브 WebView fetch를 우선 사용한다.
 */
export const webFetch: typeof fetch = (input, init) => {
  const fn = typeof window !== 'undefined' && typeof window.CapacitorWebFetch === 'function'
    ? window.CapacitorWebFetch.bind(window)
    : fetch;
  return fn(input, init);
};

/** 현재 앱 버전과 환경 정보를 미리 채운 GitHub 새 이슈 작성 주소 */
export function newIssueUrl(): string {
  const info = platform();
  const body = [
    '### 설명 / Description',
    '<!-- 무엇이 일어났는지, 무엇을 기대했는지 적어주세요. -->',
    '',
    '### 환경 / Environment',
    `- ezBoard: v${APP_VERSION}`,
    `- Platform: ${info.label}`,
  ].join('\n');
  return `${ISSUES_URL}/new?body=${encodeURIComponent(body)}`;
}

export type Platform = 'mac' | 'windows' | 'linux' | 'android' | 'web';

export function platform(): { os: Platform; arch: string; label: string } {
  const bridge = typeof window !== 'undefined' ? window.ezboard : undefined;
  if (bridge) {
    const os: Platform = bridge.platform === 'darwin' ? 'mac' : bridge.platform === 'win32' ? 'windows' : 'linux';
    return { os, arch: bridge.arch, label: `${os} ${bridge.arch} (desktop)` };
  }
  if (Capacitor.getPlatform() === 'android') return { os: 'android', arch: '', label: 'android' };
  const ua = navigator.userAgent.split(') ')[0].split(' (')[1] ?? 'browser';
  return { os: 'web', arch: '', label: `web (${ua})`.slice(0, 60) };
}

/** 바깥 링크를 시스템 브라우저로 연다 */
export async function openExternal(url: string) {
  if (window.ezboard) return window.ezboard.openExternal(url);
  if (Capacitor.isNativePlatform()) {
    const { Browser } = await import('@capacitor/browser');
    return Browser.open({ url });
  }
  window.open(url, '_blank', 'noopener');
}
