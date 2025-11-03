/**
 * FFmpeg service for transcription-related audio extraction
 */

import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import * as fs from 'fs';
import { app } from 'electron';

const execAsync = promisify(exec);

/**
 * Ensure the subtitles directory exists
 * Returns absolute path to subtitles directory
 */
export function ensureSubtitlesDirectory(): string {
  const userDataPath = app.getPath('userData');
  const subtitlesDir = path.join(userDataPath, 'subtitles');
  if (!fs.existsSync(subtitlesDir)) {
    fs.mkdirSync(subtitlesDir, { recursive: true });
  }
  return subtitlesDir;
}

/**
 * Extract audio track from a video into WAV (mono, 16kHz, PCM S16LE)
 * Optimized for transcription models.
 */
export async function extractAudioToWav(inputVideoPath: string, outputWavPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      // Ensure output directory exists
      const outDir = path.dirname(outputWavPath);
      if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
      }

      if (!ffmpeg.path) {
        reject(new Error('FFmpeg not found'));
        return;
      }

      // Extract audio with settings optimized for transcription:
      // - noVideo: Remove video stream
      // - ac 1: Audio channels = 1 (mono)
      // - ar 16000: Audio sample rate = 16kHz
      // - acodec pcm_s16le: Audio codec = PCM signed 16-bit little-endian
      // - format wav: Output format WAV
      const command = `"${ffmpeg.path}" -i "${inputVideoPath}" -vn -ac 1 -ar 16000 -acodec pcm_s16le "${outputWavPath}"`;
      
      console.log('[FFMPEG] Extracting audio:', command);

      execAsync(command)
        .then(() => {
          console.log('[FFMPEG] Audio extraction complete');
          resolve();
        })
        .catch((error) => {
          console.error('[FFMPEG] Audio extraction failed:', error);
          reject(new Error(`Failed to extract audio: ${error.message}`));
        });
    } catch (e) {
      reject(e instanceof Error ? e : new Error('Unknown error during audio extraction'));
    }
  });
}

