/**
 * Time formatting utilities for displaying time values in the Inspector
 */

/**
 * Format seconds as MM:SS.mmm or MM:SS
 * @param seconds - Time in seconds
 * @param includeMilliseconds - Whether to include milliseconds (default: true)
 * @returns Formatted time string
 */
export function formatTime(seconds: number, includeMilliseconds: boolean = true): string {
  if (isNaN(seconds) || !isFinite(seconds)) {
    return '00:00.000';
  }

  const absSeconds = Math.abs(seconds);
  const hours = Math.floor(absSeconds / 3600);
  const minutes = Math.floor((absSeconds % 3600) / 60);
  const secs = Math.floor(absSeconds % 60);
  const milliseconds = Math.floor((absSeconds % 1) * 1000);

  const hoursStr = hours > 0 ? `${hours}:` : '';
  const minutesStr = hours > 0 && minutes < 10 ? `0${minutes}:` : `${minutes}:`;
  const secsStr = secs < 10 ? `0${secs}` : `${secs}`;
  const msStr = includeMilliseconds ? `.${milliseconds.toString().padStart(3, '0')}` : '';

  if (hours > 0) {
    return `${hoursStr}${minutesStr}${secsStr}${msStr}`;
  }
  
  return `${minutesStr}${secsStr}${msStr}`;
}

/**
 * Format duration with appropriate precision
 * @param seconds - Duration in seconds
 * @returns Formatted duration string
 */
export function formatDuration(seconds: number): string {
  return formatTime(seconds, true);
}

/**
 * Format decimal value as percentage
 * @param value - Decimal value (0-2 represents 0-200%)
 * @returns Formatted percentage string
 */
export function formatPercentage(value: number): string {
  if (isNaN(value) || !isFinite(value)) {
    return '0%';
  }

  const percentage = Math.round(value * 100);
  return `${percentage}%`;
}
