import { redisClient } from '../config/redis.js';

/**
 * Checks if the Redis client is connected and ready.
 */
const isCacheReady = () => {
  return redisClient && redisClient.isReady;
};

/**
 * Get a value from the Redis cache.
 * @param {string} key Cache key
 * @returns {Promise<any>} Parsed JSON or string value, or null if key does not exist or Redis is offline.
 */
export const getCache = async (key) => {
  if (!isCacheReady()) return null;
  try {
    const value = await redisClient.get(key);
    if (!value) return null;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  } catch (err) {
    console.error(`[CACHE] Get error for key ${key}:`, err.message);
    return null;
  }
};

/**
 * Set a value in the Redis cache.
 * @param {string} key Cache key
 * @param {any} value Value to store (objects will be automatically serialized to JSON)
 * @param {number} ttlSeconds Time-to-live in seconds (default: 3600 / 1 hour)
 * @returns {Promise<boolean>} True if successful, false otherwise
 */
export const setCache = async (key, value, ttlSeconds = 3600) => {
  if (!isCacheReady()) return false;
  try {
    const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value);
    await redisClient.set(key, stringValue, {
      EX: ttlSeconds
    });
    return true;
  } catch (err) {
    console.error(`[CACHE] Set error for key ${key}:`, err.message);
    return false;
  }
};

/**
 * Delete a specific key from the cache.
 * @param {string} key Cache key
 * @returns {Promise<boolean>} True if successful, false otherwise
 */
export const delCache = async (key) => {
  if (!isCacheReady()) return false;
  try {
    await redisClient.del(key);
    return true;
  } catch (err) {
    console.error(`[CACHE] Del error for key ${key}:`, err.message);
    return false;
  }
};

/**
 * Delete all keys matching a wildcard pattern.
 * E.g. delCachePattern("chats:user:123:*")
 * @param {string} pattern Glob pattern
 * @returns {Promise<boolean>} True if successful, false otherwise
 */
export const delCachePattern = async (pattern) => {
  if (!isCacheReady()) return false;
  try {
    const keys = [];
    // Using scanIterator is safe for production as it won't block Redis
    for await (const key of redisClient.scanIterator({
      MATCH: pattern,
      COUNT: 100
    })) {
      keys.push(key);
    }

    if (keys.length > 0) {
      await redisClient.del(keys);
      console.log(`[CACHE] Invalidated ${keys.length} keys matching: "${pattern}"`);
    }
    return true;
  } catch (err) {
    console.error(`[CACHE] DelPattern error for pattern ${pattern}:`, err.message);
    return false;
  }
};
