import { createClient } from 'redis';
import dotenv from 'dotenv';
dotenv.config();

let redisClient = null;
let isRedisConnected = false;

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

try {
  const isSecure = redisUrl.startsWith('rediss://');
  redisClient = createClient({
    url: redisUrl,
    socket: {
      reconnectStrategy: (retries) => {
        // Stop reconnecting after 3 attempts to avoid blocking the event loop
        if (retries > 3) {
          console.warn('[REDIS] Max reconnect attempts reached. Bypassing Redis cache.');
          return false; // Stop reconnecting
        }
        return Math.min(retries * 500, 2000);
      },
      connectTimeout: 10000, // 10s connection timeout
      tls: isSecure ? true : undefined,
      rejectUnauthorized: false, // Prevents TLS connection validation errors on managed Redis instances (Render/Upstash)
    }
  });

  redisClient.on('error', (err) => {
    console.error('[REDIS] Error:', err.message);
    isRedisConnected = false;
  });

  redisClient.on('connect', () => {
    console.log('[REDIS] Connecting to server...');
  });

  redisClient.on('ready', () => {
    console.log('[REDIS] Connected successfully and ready!');
    isRedisConnected = true;
  });

  // Connect asynchronously
  redisClient.connect().catch((err) => {
    console.warn('[REDIS] Connection failed. Bypassing Redis cache:', err.message);
    isRedisConnected = false;
  });
} catch (error) {
  console.error('[REDIS] Failed to initialize client:', error.message);
  isRedisConnected = false;
}

export { redisClient, isRedisConnected };
