/**
 * IPC Channel Definitions and Type Safety for Caption Generation
 */

/**
 * IPC_CHANNELS - Caption generation IPC channel names
 */
export const IPC_CHANNELS = {
  /**
   * Captions generation: extract audio, transcribe, and write SRT
   */
  GENERATE_CAPTIONS: 'generate-captions',
  /**
   * Progress events for caption generation
   */
  GENERATE_CAPTIONS_PROGRESS: 'generate-captions-progress',
  /**
   * Read a text file's contents (used for loading SRT into renderer)
   */
  READ_TEXT_FILE: 'read-text-file',
} as const;

/**
 * Type representing any valid IPC channel name
 */
export type IPCChannel = typeof IPC_CHANNELS[keyof typeof IPC_CHANNELS];

// =========================================================================
// CAPTIONS (PRD 04.1)
// =========================================================================

export type GenerateCaptionsPhase = 'extracting_audio' | 'transcribing' | 'generating_srt' | 'complete' | 'error';

export interface GenerateCaptionsRequest {
  /** Media clip id (for logging/association) */
  clipId: string;
  /** Absolute path to the video file to caption */
  videoPath: string;
}

export interface GenerateCaptionsResponse {
  success: true;
  /** Absolute path to the generated SRT file */
  srtPath: string;
}

export interface GenerateCaptionsProgressEvent {
  clipId: string;
  phase: GenerateCaptionsPhase;
  message?: string;
  progress?: number; // 0..100 if applicable
  errorMessage?: string;
}

/**
 * Error response structure used across all IPC handlers
 */
export interface IPCErrorResponse {
  /** Indicates this is an error response */
  success: false;
  /** User-friendly error message */
  error: string;
  /** Technical error details (for logging/debugging) */
  details?: string;
}

/**
 * Combined response type that includes potential errors
 * This is what handlers should return
 */
export type IPCResult<T = GenerateCaptionsResponse> = T | IPCErrorResponse;

// =========================================================================
// FS Bridge (Read Text) — utility for safe file text loading in renderer
// =========================================================================

export interface ReadTextFileRequest {
  /** Absolute path to the file to read */
  path: string;
  /** Optional text encoding; defaults to 'utf8' */
  encoding?: BufferEncoding;
}

export interface ReadTextFileResponse {
  success: true;
  content: string;
}

