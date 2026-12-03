import * as WebBrowser from 'expo-web-browser';

import { sitePageInApp } from '@/lib/config';

/**
 * Opens a website page to read (the terms, the privacy policy) over the app: on iOS a sheet that a
 * pull down closes, showing just the page's content (`?view=app`). Android's in-app browser has no
 * sheet, so it opens full screen with its close button.
 */
export function openSitePage(path: string) {
  void WebBrowser.openBrowserAsync(sitePageInApp(path), {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    dismissButtonStyle: 'done',
  });
}
