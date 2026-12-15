import * as Haptics from "expo-haptics";

/** Light touches only: sending a letter, voting, and a match. Never fails loudly. */
export const haptics = {
  sent: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  vote: () => Haptics.selectionAsync().catch(() => {}),
  match: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};
