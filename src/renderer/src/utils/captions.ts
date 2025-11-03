/**
 * Caption utility functions for SRT to VTT conversion and loading
 */

/**
 * Convert SRT subtitle text to WebVTT format.
 * 
 * Performs minimal conversion:
 * - Normalizes line endings (CRLF/CR -> LF)
 * - Replaces comma decimal separators in timestamps with dots (00:00:01,000 -> 00:00:01.000)
 * - Adds WEBVTT header
 * 
 * @param srt - SRT format subtitle text
 * @returns WebVTT format subtitle text
 */
export function srtToVtt(srt: string): string {
  // Normalize newlines (CRLF/CR -> LF)
  const normalized = srt.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Replace comma decimals in timestamps with dot (00:00:01,000 -> 00:00:01.000)
  const body = normalized.replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2');
  // Ensure a WEBVTT header
  return `WEBVTT\n\n${body}`;
}

/**
 * Load an SRT file via IPC, convert it to VTT, and return an object URL for use in <track src>.
 * 
 * @param srtPath - Absolute path to the SRT file
 * @returns Promise resolving to object URL string, or null on error
 */
export async function loadSrtAsVttUrl(srtPath: string): Promise<string | null> {
  try {
    if (typeof window === 'undefined' || !(window as any).clipforge) {
      console.error('[CAPTIONS] ClipForge API not available');
      return null;
    }

    // Read SRT file via IPC
    const res = await (window as any).clipforge.file.readText(srtPath, 'utf8');
    
    if (!res.success || !res.content) {
      console.error('[CAPTIONS] Failed to read SRT file:', res.error || 'Unknown error');
      return null;
    }

    // Convert SRT to VTT
    const vtt = srtToVtt(res.content);
    
    // Create blob and object URL
    const blob = new Blob([vtt], { type: 'text/vtt' });
    const url = URL.createObjectURL(blob);
    
    return url;
  } catch (error) {
    console.error('[CAPTIONS] Error loading SRT as VTT:', error);
    return null;
  }
}

