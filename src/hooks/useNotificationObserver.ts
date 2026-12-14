import * as Linking from "expo-linking";
import type * as ExpoNotifications from "expo-notifications";
import type { Href } from "expo-router";
import { router } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

import { redirectSystemPath } from "#/app/+native-intent";
import Config from "#/constants/Config";
import { registerEvent } from "#/helpers/network/Analytics";

/**
 * Notifications already handled (counted as opened and redirected to) in this
 * app run. On a cold start the launching tap can arrive both through
 * getLastNotificationResponseAsync and the response listener; handling it
 * twice would open the article twice.
 */
const handledNotifications = new Set<string>();

/** Test helper: forget which notifications were already handled. */
export const resetHandledNotifications = () => handledNotifications.clear();

const reportOpen = (response: ExpoNotifications.NotificationResponse) => {
  const url = response.notification.request.content.data?.url;
  // Local notifications (e.g. the donation reminder) have no link; they are
  // counted under the primary site.
  void registerEvent(typeof url === "string" ? url : "", "Notification Opened");
};

/**
 * Hook to handle initial and response-based notification redirects.
 * On mount, checks last notification response and listens for new ones.
 * Each tapped notification is handled once: it is sent to Plausible as
 * "Notification Opened" and its link is opened.
 * Note: This hook is a no-op on web as notifications are not fully supported.
 */
export const useNotificationObserver = () => {
  useEffect(() => {
    // Skip on web and FOSS builds — FCM is not available
    if (Platform.OS === "web" || Config.isFoss) return;

    let isMounted = true;
    // Pending delayed redirects, cancelled on unmount so a remounted layout
    // doesn't get pushed to by a stale timer.
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let Notifications: typeof ExpoNotifications | null = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      Notifications = require("expo-notifications");
    } catch {
      return;
    }

    /**
     * Redirects to the URL from the notification response.
     * @param response - The notification response containing the URL.
     */
    const redirect = (response: ExpoNotifications.NotificationResponse) => {
      const { identifier } = response.notification.request;
      if (handledNotifications.has(identifier)) return;
      handledNotifications.add(identifier);
      reportOpen(response);
      // Mark the tap as handled on the native side too. Native keeps the last
      // response for the life of the process, so without this a JS reload
      // (Android recreating the activity, an OTA reload) would get it back
      // from getLastNotificationResponseAsync and, since the set above is JS
      // memory, count it again and redirect to it a second time.
      try {
        Notifications?.clearLastNotificationResponse();
      } catch (error) {
        console.info("Notifications: failed to clear last response", error);
      }
      const url = response.notification.request.content.data?.url;
      if (!url || typeof url !== "string") return;
      // delay redirect to allow router to be mounted
      const timer = setTimeout(() => {
        timers.delete(timer);
        // Route like an opened link: articles from a secondary WordPress feed
        // (e.g. pruefpunkt.org) need originalUrl, otherwise the article route
        // looks the slug up on the primary site and falls back to a 404 page.
        // Unrecognized URLs come back unchanged; keep their plain path.
        const target = redirectSystemPath({ path: url });
        const href = target === url ? Linking.parse(url).path : target;
        if (href) router.push(href as Href);
      }, 2000);
      timers.add(timer);
    };

    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!isMounted || !response) return;
      redirect(response);
    });

    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => redirect(response),
    );
    return () => {
      isMounted = false;
      subscription.remove();
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    };
  }, []);
};
