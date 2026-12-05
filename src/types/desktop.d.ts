export interface DesktopHttpRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

export interface DesktopHttpResponse {
  ok: boolean;
  status: number;
  text: string;
}

export interface LetheDesktopBridge {
  isDesktop: true;
  request: (payload: DesktopHttpRequest) => Promise<DesktopHttpResponse>;
}

declare global {
  interface Window {
    letheDesktop?: LetheDesktopBridge;
  }
}
