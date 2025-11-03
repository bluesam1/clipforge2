/**
 * Subtitle types for transcription feature
 */

export interface SubtitleSegment {
  start: number; // Start time in seconds (relative to clip start)
  end: number; // End time in seconds (relative to clip start)
  text: string; // Transcript text content
}

export interface SubtitleData {
  segments: SubtitleSegment[]; // Ordered list of subtitle segments
  language?: string; // Language code (e.g., 'en', 'en-US')
}

