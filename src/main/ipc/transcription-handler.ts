/**
 * IPC Handler for Caption Generation
 */

import { IpcMainInvokeEvent } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { extractAudioToWav, ensureSubtitlesDirectory } from '../services/ffmpeg';
import { generateSRTFile, transcribeAudio } from '../services/transcription';
import {
  GenerateCaptionsRequest,
  GenerateCaptionsResponse,
  GenerateCaptionsProgressEvent,
  IPCResult,
  IPCErrorResponse,
  IPC_CHANNELS,
} from '../../shared/types/ipc';

/**
 * Handle caption generation request with progress events
 */
export async function handleGenerateCaptions(
  event: IpcMainInvokeEvent,
  req: GenerateCaptionsRequest
): Promise<IPCResult<GenerateCaptionsResponse>> {
  try {
    const { clipId, videoPath } = req || ({} as GenerateCaptionsRequest);
    
    // Validate input (clipId must be string, videoPath must exist)
    if (!clipId || typeof clipId !== 'string') {
      const err: IPCErrorResponse = { success: false, error: 'Invalid clipId' };
      return err;
    }
    if (!videoPath || typeof videoPath !== 'string' || !fs.existsSync(videoPath)) {
      const err: IPCErrorResponse = { success: false, error: 'Invalid or missing videoPath' };
      return err;
    }

    // Create progress event emitter function to send updates to renderer
    const sendProgress = (e: GenerateCaptionsProgressEvent) => {
      event.sender.send(IPC_CHANNELS.GENERATE_CAPTIONS_PROGRESS, e);
    };

    // Ensure subtitle directory structure exists
    const subsDir = ensureSubtitlesDirectory();
    const tmpDir = path.join(subsDir, 'tmp');
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }

    // Generate temporary WAV file path using clipId and timestamp
    const tmpWav = path.join(tmpDir, `${clipId}-${Date.now()}.wav`);
    
    // Generate output SRT file path using clipId
    const outSrt = path.join(subsDir, `${clipId}.srt`);

    try {
      // Execute three phases with progress updates:
      // 1. Extract audio (5% progress): Extract audio from video to temporary WAV
      sendProgress({ clipId, phase: 'extracting_audio', message: 'Extracting audio...', progress: 5 });
      await extractAudioToWav(videoPath, tmpWav);

      // 2. Transcribe (50% progress): Call transcription service with audio file
      sendProgress({ clipId, phase: 'transcribing', message: 'Transcribing audio...', progress: 50 });
      const data = await transcribeAudio(tmpWav);

      // 3. Generate SRT (80% progress): Convert transcript data to SRT format
      sendProgress({ clipId, phase: 'generating_srt', message: 'Generating SRT...', progress: 80 });
      await generateSRTFile(data, outSrt);

      // Clean up temporary audio files after processing
      try {
        if (fs.existsSync(tmpWav)) {
          fs.unlinkSync(tmpWav);
        }
      } catch (err) {
        // Ignore cleanup errors
      }

      // Send completion event (100% progress) on success
      sendProgress({ clipId, phase: 'complete', message: 'Captions generated', progress: 100 });
      
      // Return success response with SRT file path
      const ok: GenerateCaptionsResponse = { success: true, srtPath: outSrt };
      return ok;
    } catch (e) {
      // Clean up temporary files on error
      try {
        if (fs.existsSync(tmpWav)) {
          fs.unlinkSync(tmpWav);
        }
      } catch (err) {
        // Ignore cleanup errors
      }
      
      // Send error event with error message on failure
      const msg = e instanceof Error ? e.message : String(e);
      const errorDetails = e instanceof Error && (e as any).response ? 
        JSON.stringify((e as any).response, null, 2) : 
        (e instanceof Error ? e.stack : String(e));
      console.error('[CAPTIONS] Error details:', {
        message: msg,
        details: errorDetails,
        phase: 'transcribing'
      });
      sendProgress({ clipId, phase: 'error', errorMessage: msg });
      
      // Return error response on failure (use more descriptive error message)
      const errorMessage = msg.includes('OPENAI_API_KEY') ? 
        'OpenAI API key not set. Please set OPENAI_API_KEY environment variable.' :
        msg.includes('Transcription failed') ? msg :
        `Caption generation failed: ${msg}`;
      const err: IPCErrorResponse = { success: false, error: errorMessage, details: errorDetails };
      return err;
    }
  } catch (e) {
    const err: IPCErrorResponse = { 
      success: false, 
      error: 'Internal error', 
      details: e instanceof Error ? e.message : String(e) 
    };
    return err;
  }
}

