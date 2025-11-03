import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { v4 as uuidv4 } from 'uuid';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { 
  ExportSettings, 
  TimelineSegment, 
  Clip, 
  Timeline, 
  Track
} from '../../shared/types/export';
import { MediaFile } from '../../shared/types/media';
import { parseSRT, filterAndOffsetSegments } from '../services/transcription';

// Export plan builder functions
export function buildExportPlan(
  _timeline: Timeline,
  clips: Clip[],
  _tracks: Track[],
  media: MediaFile[],
  tempDir: string // Pass the temp directory to ensure all segments are in the same place
): TimelineSegment[] {
  const segments: TimelineSegment[] = [];

  // Sort clips by timeline position from all tracks
  const sortedClips = [...clips]
    .sort((a, b) => a.start - b.start);

  console.log('Building export plan:', {
    totalClips: clips.length,
    allTracksClips: sortedClips.length,
    mediaFiles: media.length,
    trackBreakdown: {
      track1: clips.filter(c => c.trackId === 'track-1').length,
      track2: clips.filter(c => c.trackId === 'track-2').length,
      other: clips.filter(c => !['track-1', 'track-2'].includes(c.trackId)).length
    }
  });

  for (const clip of sortedClips) {
    const mediaFile = media.find((m) => m.id === clip.mediaId);
    if (!mediaFile) {
      console.warn(`Media file not found for clip ${clip.id}`);
      continue;
    }

    // Validate media file exists
    if (!fs.existsSync(mediaFile.path)) {
      console.warn(`Media file does not exist: ${mediaFile.path}`);
      continue;
    }

    // Validate that the clip doesn't exceed the source duration
    const maxDuration = mediaFile.duration - clip.offset;
    const actualDuration = Math.min(clip.duration, maxDuration);

    if (actualDuration <= 0) {
      console.warn(`Clip ${clip.id} has invalid duration, skipping`);
      continue;
    }

    console.log('Adding segment:', {
      clipId: clip.id,
      trackId: clip.trackId,
      inputFile: mediaFile.path,
      startTime: clip.offset,
      duration: actualDuration,
      timelineStart: clip.start
    });

    segments.push({
      inputFile: mediaFile.path,
      startTime: clip.offset, // Trim offset into source
      duration: actualDuration, // Clip duration on timeline
      outputFile: path.join(tempDir, `segment-${clip.trackId}-${clip.id}.mp4`), // Include track ID in filename
      clipId: clip.id,
    });
  }

  console.log('Export plan complete:', { segmentsCount: segments.length });

  return segments;
}

export function buildFFmpegCommands(
  segments: TimelineSegment[],
  settings: ExportSettings,
  outputPath: string,
  tempDir: string,
  clips: Clip[], // Pass clips to understand track relationships
  media: MediaFile[] // Pass media to access subtitle paths
): string[] {
  const commands: string[] = [];
  const tempSrtPaths: string[] = [];
  const enableSubtitles = settings.enableSubtitles ?? false;
  
  console.log('Building FFmpeg commands for multi-track export:', {
    segmentsCount: segments.length,
    settings,
    outputPath,
    tempDir,
    clipsCount: clips.length,
    enableSubtitles
  });

  // Create temp directory for adjusted SRT files
  const srtTempDir = path.join(tempDir, 'subtitles');
  if (enableSubtitles && !fs.existsSync(srtTempDir)) {
    fs.mkdirSync(srtTempDir, { recursive: true });
  }

  // Helper function to create temporary SRT file for a clip window
  const makeTempSrtForWindow = (originalSrtPath: string, start: number, end: number): string | null => {
    try {
      const content = fs.readFileSync(originalSrtPath, 'utf8');
      const segs = parseSRT(content);
      
      console.log(`[EXPORT] Filtering subtitles for window [${start}, ${end}]:`, {
        originalSegments: segs.length,
        originalSegmentsPreview: segs.slice(0, 3).map(s => ({ start: s.start, end: s.end, text: s.text.substring(0, 20) }))
      });
      
      const trimmed = filterAndOffsetSegments(segs, start, end);
      
      console.log(`[EXPORT] Filtered subtitle segments:`, {
        filteredCount: trimmed.length,
        filteredSegments: trimmed.slice(0, 3).map(s => ({ start: s.start, end: s.end, text: s.text.substring(0, 20) }))
      });
      
      if (trimmed.length === 0) return null;
      const outPath = path.join(srtTempDir, `${uuidv4()}.srt`);
      const srtContent = trimmed
        .map((seg, idx) => {
          const startTs = toSrtTimestamp(seg.start);
          const endTs = toSrtTimestamp(Math.max(seg.end, seg.start + 0.5));
          return `${idx + 1}\n${startTs} --> ${endTs}\n${seg.text}\n`;
        })
        .join('\n');
      fs.writeFileSync(outPath, srtContent, 'utf8');
      tempSrtPaths.push(outPath);
      
      console.log(`[EXPORT] Created temp SRT file:`, {
        path: outPath,
        segmentsCount: trimmed.length,
        firstSegment: trimmed[0] ? { start: trimmed[0].start, end: trimmed[0].end } : null
      });
      
      return outPath;
    } catch (err) {
      console.error(`Error creating temp SRT for window [${start}, ${end}]:`, err);
      return null;
    }
  };

  // Helper function to convert seconds to SRT timestamp format (HH:MM:SS,mmm)
  const toSrtTimestamp = (sec: number): string => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 1000);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
  };

  // Helper function to escape file paths for FFmpeg subtitle filter
  const escapeFFmpegPathForFilter = (filePath: string): string => {
    // Convert to forward slashes and escape special characters for FFmpeg filter paths
    // FFmpeg subtitle filter on Windows needs proper escaping
    let escaped = filePath.replace(/\\/g, '/');
    // Escape special characters that FFmpeg filter parser interprets
    escaped = escaped.replace(/:/g, '\\:');
    escaped = escaped.replace(/\[/g, '\\[');
    escaped = escaped.replace(/\]/g, '\\]');
    escaped = escaped.replace(/'/g, "\\'");
    // For Windows paths, ensure drive letters are properly handled
    // C:/path -> C\\:/path in filter context
    if (escaped.match(/^[A-Za-z]:/)) {
      escaped = escaped.replace(/^([A-Za-z]):/, '$1\\\\:');
    }
    return escaped;
  };

  // Group segments by track
  const track1Segments = segments.filter(s => s.outputFile.includes('track-1-'));
  const track2Segments = segments.filter(s => s.outputFile.includes('track-2-'));
  
  console.log('Track breakdown:', {
    track1Segments: track1Segments.length,
    track2Segments: track2Segments.length
  });

  // Step 1: Extract each segment with optional subtitle burning
  for (const seg of segments) {
    const inputFile = seg.inputFile.replace(/\\/g, '/');
    const outputFile = seg.outputFile.replace(/\\/g, '/');
    
    // Find the clip and media for this segment
    const clip = clips.find(c => c.id === seg.clipId);
    const mediaFile = clip ? media.find(m => m.id === clip.mediaId) : null;
    
    // Create temporary SRT file if subtitles are enabled and available
    let subtitlePath = '';
    if (enableSubtitles && mediaFile?.subtitlesPath && fs.existsSync(mediaFile.subtitlesPath)) {
      // seg.startTime is the trim offset (where to start in source media)
      // seg.duration is the clip duration
      // When using filter-based trimming, the video stream starts at 0 after trimming
      // The subtitle window should be [seg.startTime, seg.startTime + seg.duration] in source time
      // But then offset by -seg.startTime so they're relative to the extracted clip (starting at 0)
      const tempSrtPath = makeTempSrtForWindow(mediaFile.subtitlesPath, seg.startTime, seg.startTime + seg.duration);
      if (tempSrtPath) {
        subtitlePath = escapeFFmpegPathForFilter(tempSrtPath);
        console.log('[EXPORT] Adding subtitle filter:', {
          clipId: clip?.id,
          clipOffset: clip?.offset,
          clipDuration: clip?.duration,
          segStartTime: seg.startTime,
          segDuration: seg.duration,
          originalPath: mediaFile.subtitlesPath,
          tempSrtPath,
          escapedPath: subtitlePath
        });
      } else {
        console.log('[EXPORT] No subtitle segments for window, skipping subtitle filter');
      }
    } else {
      console.log('[EXPORT] Subtitles disabled or not available:', {
        enableSubtitles,
        hasSubtitlesPath: !!mediaFile?.subtitlesPath,
        subtitlesPathExists: mediaFile?.subtitlesPath ? fs.existsSync(mediaFile.subtitlesPath) : false
      });
    }
    
    // Use filter-based trimming for accurate subtitle timing
    // When using filter-based trimming, the video stream starts at 0 in the filter chain
    // This ensures the subtitle filter sees a video stream starting at 0, matching the SRT timings
    // This is more reliable than using -ss/-t which can cause timing issues with subtitle filters
    let filterComplex = '';
    let maps = '';
    
    if (subtitlePath) {
      // Build filter chain: trim -> setpts (reset to 0) -> subtitles
      // This ensures subtitles see a video starting at 0
      filterComplex = `-filter_complex "[0:v]trim=start=${seg.startTime}:end=${seg.startTime + seg.duration},setpts=PTS-STARTPTS[vtrim];[vtrim]subtitles='${subtitlePath}':force_style='FontSize=24'[vout];[0:a]atrim=start=${seg.startTime}:end=${seg.startTime + seg.duration},asetpts=PTS-STARTPTS[aout]"`;
      maps = `-map "[vout]" -map "[aout]"`;
    } else {
      // No subtitles, simpler filter chain
      filterComplex = `-filter_complex "[0:v]trim=start=${seg.startTime}:end=${seg.startTime + seg.duration},setpts=PTS-STARTPTS[vout];[0:a]atrim=start=${seg.startTime}:end=${seg.startTime + seg.duration},asetpts=PTS-STARTPTS[aout]"`;
      maps = `-map "[vout]" -map "[aout]"`;
    }
    
    const command = `"${getFFmpegPath()}" -i "${inputFile}" ` +
      `${filterComplex} ${maps} ` +
      `-c:v libx264 -c:a aac -avoid_negative_ts make_zero ` +
      `"${outputFile}"`;
    
    console.log('Generated segment command:', command);
    commands.push(command);
  }

  // Step 2: Create multi-track composition command
  const crf = getQualityCRF(settings.quality);
  const fps = settings.fps === 'match-source' ? '' : `-r ${settings.fps}`;

  // Build complex filter for multi-track composition
  const filterComplex = buildMultiTrackFilter(segments, clips, tempDir, settings.resolution);
  
  const finalCommand = `"${getFFmpegPath()}" ${buildInputArguments(segments)} ` +
    `-filter_complex "${filterComplex}" ` +
    `-map "[vout]" -map "[aout]" ` +
    `-c:v libx264 -preset medium -crf ${crf} ` +
    `-c:a aac -b:a 128k -ar 48000 ` +
    `-pix_fmt yuv420p ` +
    `-movflags +faststart ` +
    `${fps} ` +
    `"${outputPath.replace(/\\/g, '/')}"`;

  console.log('Generated multi-track composition command:', finalCommand);
  commands.push(finalCommand);

  return commands;
}

function buildInputArguments(segments: TimelineSegment[]): string {
  // Use output files (extracted segments) instead of input files (original sources)
  // These segments already have subtitles burned in if enabled
  return segments
    .map(seg => seg.outputFile.replace(/\\/g, '/'))
    .map(output => `-i "${output}"`)
    .join(' ');
}

function buildMultiTrackFilter(segments: TimelineSegment[], clips: Clip[], _tempDir: string, resolution: ExportSettings['resolution']): string {
  // Build filter using extracted segments (already have subtitles burned in if enabled)
  // Handle overlapping clips: Track 1 is base, Track 2 overlays on top
  // Then concatenate the composited clips
  
  const totalDuration = Math.max(...clips.map(c => c.start + c.duration));
  console.log('Building multi-track filter for duration:', totalDuration);
  
  console.log('Using extracted segment files (with subtitles burned in):', segments.map(s => s.outputFile));
  
  // Separate segments by track
  const track1Segments = segments.filter(s => {
    const clip = clips.find(c => c.id === s.clipId);
    return clip?.trackId === 'track-1';
  });
  
  const track2Segments = segments.filter(s => {
    const clip = clips.find(c => c.id === s.clipId);
    return clip?.trackId === 'track-2';
  });
  
  // Create a map from clip ID to segment index for quick lookup
  const clipToSegmentIndex = new Map<string, number>();
  segments.forEach((seg, index) => {
    clipToSegmentIndex.set(seg.clipId, index);
  });
  
  // Create a map from clip ID to clip for quick lookup
  const clipMap = new Map<string, Clip>();
  clips.forEach(clip => {
    clipMap.set(clip.id, clip);
  });
  
  const filters: string[] = [];
  
  // Helper to find overlapping Track 2 clips for a given Track 1 clip
  const findOverlays = (baseClip: Clip): Clip[] => {
    return track2Segments
      .map(seg => clipMap.get(seg.clipId))
      .filter((clip): clip is Clip => {
        if (!clip) return false;
        // Check if there's overlap on the timeline
        const overlapStart = Math.max(baseClip.start, clip.start);
        const overlapEnd = Math.min(baseClip.start + baseClip.duration, clip.start + clip.duration);
        return overlapEnd > overlapStart;
      });
  };
  
  // Process each Track 1 (base) clip
  track1Segments.forEach((baseSeg, i) => {
    const baseClip = clipMap.get(baseSeg.clipId);
    if (!baseClip) return;
    
    const baseIndex = clipToSegmentIndex.get(baseSeg.clipId) ?? 0;
    const baseDuration = baseClip.duration;
    
    // Get base video and audio streams
    const baseVLabel = `bv${i}`;
    const baseALabel = `ba${i}`;
    filters.push(`[${baseIndex}:v]setpts=PTS-STARTPTS[${baseVLabel}]`);
    filters.push(`[${baseIndex}:a]asetpts=PTS-STARTPTS[${baseALabel}]`);
    
    // Find overlapping Track 2 clips
    const overlays = findOverlays(baseClip);
    const overlayAudioLabels: string[] = [];
    let currentVLabel = baseVLabel;
    
    // Apply each overlay
    overlays.forEach((overlayClip, ovIndex) => {
      const overlayIndex = clipToSegmentIndex.get(overlayClip.id);
      if (overlayIndex === undefined) return;
      
      // Calculate overlap window relative to timeline
      const overlapStart = Math.max(baseClip.start, overlayClip.start);
      const overlapEnd = Math.min(baseClip.start + baseClip.duration, overlayClip.start + overlayClip.duration);
      const overlapDur = Math.max(0, overlapEnd - overlapStart);
      
      if (overlapDur <= 0) return;
      
      // Calculate delay: when does overlay appear within base clip (relative to base clip start at 0)
      const delayInBase = overlapStart - baseClip.start;
      
      // Calculate how much of overlay to use (clamp to base clip duration)
      const effectiveOverlapDur = Math.min(overlapDur, baseDuration - delayInBase);
      
      // Calculate padding after overlay (to fill rest of base clip)
      const padAfter = Math.max(0, baseDuration - delayInBase - effectiveOverlapDur);
      
      // Calculate overlay trim points in source (overlay clip starts at 0 in extracted segment)
      const overlayTrimStart = overlapStart - overlayClip.start;
      const overlayTrimEnd = overlayTrimStart + effectiveOverlapDur;
      
      // Overlay video: trim, add padding, overlay on base
      const ovPaddedLabel = `ovpad${i}_${ovIndex}`;
      // Scale overlay proportionally, use base video height as reference
      filters.push(
        `[${overlayIndex}:v]trim=start=${overlayTrimStart}:end=${overlayTrimEnd},setpts=PTS-STARTPTS,format=rgba,scale=-2:main_h,tpad=start_duration=${delayInBase}:stop_duration=${padAfter}:color=0x00000000[${ovPaddedLabel}]`
      );
      
      // Apply overlay to current video
      const nextVLabel = `v${i}_ov${ovIndex}`;
      filters.push(
        `[${currentVLabel}][${ovPaddedLabel}]overlay=x=main_w-w-20:y=main_h-h-20:shortest=1[${nextVLabel}]`
      );
      currentVLabel = nextVLabel;
      
      // Overlay audio: trim, add delay/padding, prepare for mixing
      const oaPaddedLabel = `oapad${i}_${ovIndex}`;
      // Build audio filter chain with delay and padding
      let audioFilters = `[${overlayIndex}:a]atrim=start=${overlayTrimStart}:end=${overlayTrimEnd},asetpts=PTS-STARTPTS`;
      
      // Add delay if needed
      if (delayInBase > 0) {
        const delayMs = Math.round(delayInBase * 1000);
        audioFilters += `,adelay=${delayMs}|${delayMs}`;
      }
      
      // Add padding if needed (only if padAfter > 0, as apad with pad_dur=0 can fail)
      if (padAfter > 0) {
        audioFilters += `,apad=pad_dur=${padAfter}`;
      }
      
      // Final trim to base duration
      audioFilters += `,atrim=end=${baseDuration}[${oaPaddedLabel}]`;
      filters.push(audioFilters);
      overlayAudioLabels.push(oaPaddedLabel);
    });
    
    // Mix base audio with overlay audio
    const finalALabel = overlayAudioLabels.length > 0 
      ? `amix${i}` 
      : baseALabel;
    
    if (overlayAudioLabels.length > 0) {
      const audioInputs = [baseALabel, ...overlayAudioLabels].map(label => `[${label}]`).join('');
      filters.push(`${audioInputs}amix=inputs=${overlayAudioLabels.length + 1}:duration=first:dropout_transition=0[${finalALabel}]`);
    }
    
    // Final labels for this composited clip - use current labels directly for concatenation
    // Video and audio are already at the correct state, just rename to standard labels
    // We use setpts/null filters to rename without modifying
    filters.push(`[${currentVLabel}]setpts=PTS-STARTPTS[v${i}]`);
    filters.push(`[${finalALabel}]asetpts=PTS-STARTPTS[a${i}]`);
  });
  
  // Concatenate all composited clips
  if (track1Segments.length > 0) {
    const videoInputs = track1Segments.map((_, i) => `[v${i}]`).join('');
    const audioInputs = track1Segments.map((_, i) => `[a${i}]`).join('');
    
    filters.push(`${videoInputs}concat=n=${track1Segments.length}:v=1:a=0[concat_v]`);
    filters.push(`[concat_v]scale=${getResolutionScale(resolution)}[vout]`);
    filters.push(`${audioInputs}concat=n=${track1Segments.length}:v=0:a=1[aout]`);
  } else {
    // No Track 1 clips, just concatenate all segments
    segments.forEach((_seg, index) => {
      filters.push(`[${index}:v]setpts=PTS-STARTPTS[v${index}]`);
      filters.push(`[${index}:a]asetpts=PTS-STARTPTS[a${index}]`);
    });
    
    const videoInputs = segments.map((_, i) => `[v${i}]`).join('');
    const audioInputs = segments.map((_, i) => `[a${i}]`).join('');
    
    filters.push(`${videoInputs}concat=n=${segments.length}:v=1:a=0[concat_v]`);
    filters.push(`[concat_v]scale=${getResolutionScale(resolution)}[vout]`);
    filters.push(`${audioInputs}concat=n=${segments.length}:v=0:a=1[aout]`);
  }
  
  return filters.join('; ');
}

export function getResolutionScale(resolution: ExportSettings['resolution']): string {
  switch (resolution) {
    case '1080p':
      return '1920:1080';
    case '720p':
      return '1280:720';
    case '4k':
      return '3840:2160';
    case 'source':
    default:
      return '-1:-1'; // No scaling
  }
}

export function getQualityCRF(quality: ExportSettings['quality']): number {
  switch (quality) {
    case 'high':
      return 20;
    case 'medium':
      return 23;
    case 'low':
      return 26;
    default:
      return 23;
  }
}

export function getTempDir(): string {
  const tempDir = path.join(os.tmpdir(), 'clipforge-export', uuidv4());
  
  // Ensure temp directory exists
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }
  
  return tempDir;
}

export function cleanupTempFiles(tempDir: string): void {
  try {
    if (fs.existsSync(tempDir)) {
      // Clean up temporary SRT files first (in subtitles subdirectory)
      const srtTempDir = path.join(tempDir, 'subtitles');
      if (fs.existsSync(srtTempDir)) {
        fs.rmSync(srtTempDir, { recursive: true, force: true });
        console.log(`Cleaned up SRT temp directory: ${srtTempDir}`);
      }
      // Then clean up the entire temp directory
      fs.rmSync(tempDir, { recursive: true, force: true });
      console.log(`Cleaned up temp directory: ${tempDir}`);
    }
  } catch (error) {
    console.error(`Error cleaning up temp directory ${tempDir}:`, error);
  }
}

export function getFFmpegPath(): string {
  if (!ffmpeg.path) {
    throw new Error('FFmpeg not found');
  }
  
  // Test if FFmpeg is accessible
  try {
    const { execSync } = require('child_process');
    execSync(`"${ffmpeg.path}" -version`, { timeout: 5000 });
    console.log('FFmpeg version check passed');
  } catch (error) {
    console.error('FFmpeg version check failed:', error);
    throw new Error(`FFmpeg not accessible: ${error}`);
  }
  
  return ffmpeg.path;
}

export function validateExportSettings(settings: ExportSettings): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!settings.filename.trim()) {
    errors.push('Filename is required');
  }

  if (!settings.outputPath.trim()) {
    errors.push('Output path is required');
  }

  if (!settings.filename.match(/^[a-zA-Z0-9._-]+$/)) {
    errors.push('Filename contains invalid characters');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function estimateFileSize(
  duration: number,
  settings: ExportSettings
): number {
  // Rough estimation based on quality and resolution
  const baseSizePerMinute = 50; // MB at 1080p medium quality
  
  const qualityMultiplier = (() => {
    switch (settings.quality) {
      case 'high': return 1.2;
      case 'medium': return 1.0;
      case 'low': return 0.5;
      default: return 1.0;
    }
  })();

  const resolutionMultiplier = (() => {
    switch (settings.resolution) {
      case '4k': return 4.0;
      case '1080p': return 1.0;
      case '720p': return 0.5;
      case 'source': return 1.0; // Assume 1080p for estimation
      default: return 1.0;
    }
  })();

  const estimatedSize = (duration / 60) * baseSizePerMinute * qualityMultiplier * resolutionMultiplier;
  return Math.round(estimatedSize * 1024 * 1024); // Convert to bytes
}
