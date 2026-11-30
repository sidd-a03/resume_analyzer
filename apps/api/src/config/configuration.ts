import { validateEnv, type Env } from './env.js';

// The fields both ioredis and BullMQ accept (their own option types don't match each other)
interface RedisConnection {
    host?: string;
    port?: number;
    username?: string;
    password?: string;
    tls?: object;
}

function redisOptions(env: Env): RedisConnection {
    if (env.REDIS_URL) {
        const url = new URL(env.REDIS_URL);
        return {
            host: url.hostname,
            port: Number(url.port) || 6379,
            username: decodeURIComponent(url.username) || undefined,
            password: decodeURIComponent(url.password) || undefined,
            // rediss:// (Upstash, most hosted Redis) means the connection must use TLS
            ...(url.protocol === 'rediss:' && { tls: {} }),
        };
    }
    return { host: env.REDIS_HOST, port: env.REDIS_PORT, password: env.REDIS_PASSWORD };
}

const configuration = () => {
    const env = validateEnv(process.env);
    return {
        nodeEnv: env.NODE_ENV,
        port: env.PORT,
        keepAliveUrl: env.KEEP_ALIVE_URL,
        expoAccessToken: env.EXPO_ACCESS_TOKEN,
        frontendUrl: env.FRONTEND_URL,
        trustProxy: env.TRUST_PROXY,
        observe: {
            appKey: env.OBSERVE_APP_KEY,
            appSecret: env.OBSERVE_APP_SECRET,
        },
        database: {
            url: env.DATABASE_URL,
        },
        auth: {
            secret: env.BETTER_AUTH_SECRET,
            url: env.BETTER_AUTH_URL,
            clientIpHeader: env.CLIENT_IP_HEADER,
            cookieDomain: env.COOKIE_DOMAIN,
            passkeyAndroidOrigins: env.PASSKEY_ANDROID_ORIGINS?.split(",").map((o) => o.trim()).filter(Boolean) ?? [],
            google: { 
                clientId: env.GOOGLE_CLIENT_ID, 
                clientSecret: env.GOOGLE_CLIENT_SECRET 
            },
            github: { 
                clientId: env.GITHUB_CLIENT_ID, 
                clientSecret: env.GITHUB_CLIENT_SECRET
             },
            turnstileSecretKey: env.TURNSTILE_SECRET_KEY,
        },
        razorpay: {
            keyId: env.RAZORPAY_KEY_ID,
            keySecret: env.RAZORPAY_KEY_SECRET,
        },
        redis: redisOptions(env),
        queuePrefix: env.QUEUE_PREFIX,
        retention: {
            days: env.RETENTION_DAYS,
        },
        welcome: {
            riskHashSecret: env.RISK_HASH_SECRET,
            dailyCap: env.WELCOME_DAILY_CAP,
        },
        gemini: {
            apiKey: env.GEMINI_API_KEY,
            previewModel: env.GEMINI_MODEL_PREVIEW,
            fullModel: env.GEMINI_MODEL_FULL,
            fallbackModel: env.GEMINI_MODEL_FALLBACK,
        },
    };
};

export type AppConfig = ReturnType<typeof configuration>;

export default configuration;
