import { z } from "zod";

/** Expo push tokens look like ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx] (older ones: ExpoPushToken[...]). */
export const EXPO_PUSH_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$/;

export const PUSH_PLATFORMS = ["android", "ios"] as const;

export const registerPushTokenSchema = z.object({
    token: z.string().trim().regex(EXPO_PUSH_TOKEN, "Not an Expo push token"),
    platform: z.enum(PUSH_PLATFORMS),
});

export type RegisterPushTokenInput = z.infer<typeof registerPushTokenSchema>;

export const removePushTokenSchema = registerPushTokenSchema.pick({ token: true });

export type RemovePushTokenInput = z.infer<typeof removePushTokenSchema>;
