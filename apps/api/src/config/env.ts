import { z } from 'zod';

const required = z.string().trim().min(1, 'is required');
// An empty value (KEY=) counts as unset
const optional = z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().trim().min(1).optional());

export const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(8080),
    FRONTEND_URL: z.url(),
    TRUST_PROXY: optional,
    CLIENT_IP_HEADER: optional,

    COOKIE_DOMAIN: optional,

    // Comma-separated `android:apk-key-hash:<base64url SHA-256>` entries, one per signing key of the Android app, so
    // passkeys created in the app are accepted. Android reports these instead of a web origin.
    PASSKEY_ANDROID_ORIGINS: optional,

    EXPO_ACCESS_TOKEN: optional,
    KEEP_ALIVE_URL: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.url().optional()),

    OBSERVE_APP_KEY: optional,
    OBSERVE_APP_SECRET: optional,

    DATABASE_URL: z.url(),

    BETTER_AUTH_SECRET: z.string().min(32, 'must be at least 32 characters'),
    BETTER_AUTH_URL: z.url(),

    GOOGLE_CLIENT_ID: required,
    GOOGLE_CLIENT_SECRET: required,

    GITHUB_CLIENT_ID: required,
    GITHUB_CLIENT_SECRET: required,

    TURNSTILE_SECRET_KEY: required,

    RAZORPAY_KEY_ID: required,
    RAZORPAY_KEY_SECRET: required,

    RISK_HASH_SECRET: z.string().min(32, 'must be at least 32 characters'),
    WELCOME_DAILY_CAP: z.coerce.number().int().nonnegative().default(200),
    RETENTION_DAYS: z.coerce.number().int().positive().default(7),

    REDIS_URL: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.url().optional()),
    REDIS_HOST: optional,
    REDIS_PORT: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.coerce.number().int().positive().optional()),
    REDIS_PASSWORD: optional,
    
    QUEUE_PREFIX: z.string().trim().min(1).default('bull'),

    GEMINI_API_KEY: optional,
    GEMINI_MODEL_PREVIEW: z.string().trim().min(1).default('gemini-flash-lite-latest'),
    GEMINI_MODEL_FULL: z.string().trim().min(1).default('gemini-flash-latest'),
    GEMINI_MODEL_FALLBACK: z.string().trim().min(1).default('gemini-flash-lite-latest'),
}).refine((env) => env.REDIS_URL || (env.REDIS_HOST && env.REDIS_PORT), {
    message: 'set REDIS_URL, or REDIS_HOST and REDIS_PORT',
    path: ['REDIS_URL'],
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
    const result = envSchema.safeParse(raw);
    
    if (!result.success) {
        const problems = result.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`).join('\n');
        throw new Error(`Invalid environment variables in apps/api/.env:\n${problems}`);
    }
    return result.data;
}
