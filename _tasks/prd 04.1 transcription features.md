# PRD 04.1: Transcription Features

> **Parent Document:** [High-Level PRD](../_planning/High-Level%20PRD.md)  
> **Phase:** 4.1 (Post-Recording)  
> **Depends On:** Phase 4 (Recording), Phase 2 (Timeline Core)  
> **Goal:** Add automatic caption generation using OpenAI API, display captions in video player, and support burned-in captions in exports

---

## Overview

This feature enables ClipForge to automatically generate captions/subtitles from video audio using OpenAI's transcription API. Users can generate SRT caption files for their video clips, display captions in the video player, and optionally burn captions into exported videos for accessibility and distribution.

**Success Criteria:** Users can generate captions for any video clip with audio, see captions displayed in the video player during preview, and optionally include captions in exported videos.

---

## User Stories

### Automatic Caption Generation

- As a user, I can **generate captions** for any video clip with audio from my media library
- As a user, I can see a **progress indicator** while caption generation is processing (extracting audio, transcribing, generating SRT)
- As a user, generated captions are **automatically saved** as SRT files and associated with their video clips
- As a user, I can see a **"Captions" badge** on clips that have captions already generated
- As a user, I can **re-generate captions** if needed (button is enabled after completion)

### Caption Display in Video Player

- As a user, captions are **automatically displayed** in the video player when available for the current clip
- As a user, captions appear as **standard HTML5 subtitles** with proper timing
- As a user, captions are **converted from SRT to VTT** format for browser compatibility
- As a user, captions **sync correctly** with video playback

### Caption Export Integration

- As a user, I can **include captions in exported videos** as burned-in subtitles
- As a user, the export dialog shows a **checkbox** to include captions (when available)
- As a user, burned-in captions are **permanently embedded** in the exported video file
- As a user, exported videos with captions are **accessible** without separate subtitle files

---

## Technical Requirements

### Transcription Service

**OpenAI API Integration:**

The transcription service uses OpenAI's transcription API (GPT-4o Transcribe) to convert audio to text with timestamps. The service should:

- Initialize OpenAI client using API key from environment variables
- Support model selection via environment variable (defaults to 'gpt-4o-transcribe')
- Call the transcription API with verbose_json format to receive timestamped segments
- Map API response segments to internal subtitle segment format (start time, end time, text)
- Return subtitle data object with ordered segments

**Audio Extraction:**

Audio is extracted from video files using FFmpeg before transcription. The extraction process should:

- Extract audio track from video file
- Convert to mono WAV format
- Use 16kHz sample rate for optimal API compatibility
- Use PCM S16LE codec format
- Save to temporary WAV file for transcription
- Clean up temporary files after processing

### SRT File Generation

**SRT Format Implementation:**

The SRT file generation should:

- Accept subtitle data object with ordered segments
- Format each segment with sequential index number
- Convert start/end times from seconds to SRT timestamp format (HH:MM:SS,mmm)
- Ensure minimum duration of 0.5 seconds between start and end times
- Skip empty segments (no text content)
- Write formatted SRT content to output file path
- Use UTF-8 encoding for international character support

**SRT Timestamp Format:**
- Format: `HH:MM:SS,mmm` (e.g., `00:01:23,500`)
- Hours, minutes, seconds padded to 2 digits
- Milliseconds padded to 3 digits
- Comma separator between seconds and milliseconds

### Caption Data Model

**Subtitle Segment Interface:**
- `start`: number - Start time in seconds (relative to clip start)
- `end`: number - End time in seconds (relative to clip start)
- `text`: string - Transcript text content

**Subtitle Data Interface:**
- `segments`: array of subtitle segments - Ordered list of subtitle segments
- `language?`: string (optional) - Language code (e.g., 'en', 'en-US')

**Media Clip Extension:**
- Subtitle file path field (optional, string | null) - Absolute path to generated SRT file
- Should be updated when captions are generated for a clip
- Used to determine if captions are available for a clip

### IPC Handler

**Caption Generation Request:**

The IPC handler for caption generation should:

- Accept caption generation request with clipId and videoPath
- Validate input (clipId must be string, videoPath must exist)
- Create progress event emitter function to send updates to renderer
- Ensure subtitle directory structure exists
- Generate temporary WAV file path using clipId and timestamp
- Generate output SRT file path using clipId
- Execute three phases with progress updates:
  1. **Extract audio** (5% progress): Extract audio from video to temporary WAV
  2. **Transcribe** (50% progress): Call transcription service with audio file
  3. **Generate SRT** (80% progress): Convert transcript data to SRT format
- Clean up temporary audio files after processing
- Send completion event (100% progress) on success
- Send error event with error message on failure
- Return success response with SRT file path, or error response on failure

### VTT Conversion for Video Player

**SRT to VTT Conversion:**

The conversion utility should:

- Accept SRT file content as string
- Normalize line endings (CRLF and CR to LF)
- Convert SRT timestamp format to VTT format:
  - Replace comma separator with dot in timestamps (00:00:01,000 → 00:00:01.000)
- Prepend WEBVTT header to converted content
- Return complete VTT-formatted string

**Load SRT as VTT URL:**

The loader function should:

- Accept SRT file path
- Read SRT file content via IPC
- Convert SRT content to VTT format
- Create Blob object with 'text/vtt' MIME type
- Generate object URL for use in HTML5 video track element
- Return object URL on success, null on error
- Handle object URL cleanup to prevent memory leaks

### Video Player Integration

**HTML5 Track Element:**

The VideoPlayer component should:

- Accept subtitle file path prop (string | null) for subtitle file path
- Maintain state for VTT object URL
- Load subtitles when subtitle path changes:
  - If path is null, clear subtitle URL
  - If path exists, convert SRT to VTT and generate object URL
- Use React useEffect hook to handle subtitle loading and cleanup
- Clean up object URL when component unmounts or path changes
- Render HTML5 `<track>` element when subtitle URL is available:
  - Set `kind="subtitles"` attribute
  - Set `src` to generated VTT object URL
  - Set `default` attribute to enable captions by default
- Handle subtitle loading errors gracefully

### Storage & File Management

**Subtitle Directory:**

The directory management function should:

- Get application user data directory path
- Create 'subtitles' subdirectory if it doesn't exist
- Return absolute path to subtitles directory
- Ensure directory structure exists before file operations

**File Structure:**

```
{userData}/subtitles/
├── {clipId}.srt          # Generated SRT files
└── tmp/
    └── {clipId}-{timestamp}.wav  # Temporary audio files (deleted after use)
```

### Segment Filtering for Trimmed Clips

**Utility for Clip Trimming:**

The segment filtering function should:

- Accept original segments array, clip start time, and clip end time
- Filter segments to only include those that overlap with clip time range
- Calculate overlap region for each segment (max of start times, min of end times)
- Offset segment times to be relative to clip start (clip starts at 0)
- Skip segments with no overlap (end <= start after calculation)
- Return filtered and offset segments array
- Preserve original segment text content

---

## UI Components

### MediaLibrary Component Integration

**Generate Captions Button:**

The MediaLibrary component should:

- Track generating state for each clip (use Set to store clip IDs)
- Subscribe to caption generation progress events via IPC
- Display "Generate Captions" button for clips without subtitles
- Display "Captions" badge for clips that already have subtitles
- Handle caption generation on button click:
  - Prevent duplicate requests (check if already generating or has captions)
  - Add clip ID to generating set
  - Call IPC handler to generate captions
  - Update clip with subtitle path on success
  - Show error message on failure
  - Remove clip ID from generating set when complete
- Disable button while generation is in progress
- Show "Generating…" text during processing

### Export Modal Integration

**Burned-in Captions Option:**

The ExportModal component should:

- Track subtitle enable state (defaults to true)
- Determine if any clips have captions available (check for subtitle file path)
- Display checkbox labeled "Include Captions (burned-in)"
- Checkbox should be:
  - Checked when captions are available and enabled
  - Disabled when no clips have captions available
  - Toggle enabled state on user interaction
- Pass subtitle enable flag to export handler
- Export service should burn captions into video when flag is true

---

## Acceptance Criteria

### Must Have

- [ ] Users can generate captions for any video clip with audio from the media library
- [ ] Caption generation shows progress through phases (extracting audio, transcribing, generating SRT)
- [ ] Generated SRT files are saved and associated with clips
- [ ] Clips with captions show a visual indicator (badge) in the media library
- [ ] Captions are automatically displayed in the video player when available
- [ ] Captions sync correctly with video playback timing
- [ ] Users can include captions as burned-in subtitles in exported videos
- [ ] Export dialog shows checkbox to include captions (when captions are available)
- [ ] OpenAI API key configuration is required for caption generation

### Nice to Have

- [ ] Support for multiple languages in transcription
- [ ] Batch caption generation for multiple clips
- [ ] Caption file management (delete, regenerate)
- [ ] Caption styling options for burned-in export
- [ ] Progress cancellation for caption generation
- [ ] Error handling with user-friendly messages

---

## Dependencies

### npm Packages

```json
{
  "dependencies": {
    "openai": "^4.x", // OpenAI API client
    "fluent-ffmpeg": "^2.x", // FFmpeg wrapper (existing)
    "ffmpeg-static": "^5.x" // FFmpeg binary (existing)
  },
  "devDependencies": {
    "@types/node": "^20.x" // Node.js types (existing)
  }
}
```

### Environment Variables

```bash
# Required for caption generation
OPENAI_API_KEY=sk-...

# Optional: Specify transcription model (defaults to 'gpt-4o-transcribe')
TRANSCRIBE_MODEL=gpt-4o-transcribe
```

---

## Implementation Steps

1. **Transcription Service** (1 day)
   - Implement OpenAI API client initialization
   - Create transcription function to convert audio to text with timestamps
   - Implement error handling

2. **Audio Extraction** (0.5 day)
   - Add audio extraction function to FFmpeg service
   - Configure audio settings (mono, 16kHz, PCM)
   - Handle temporary file cleanup

3. **SRT Generation** (0.5 day)
   - Implement SRT file generation function
   - Create SRT timestamp formatting utility
   - Handle edge cases (empty segments, timing validation)

4. **IPC Handler** (0.5 day)
   - Create IPC handler for caption generation requests
   - Implement progress event emission
   - Add error handling and cleanup

5. **UI Integration - MediaLibrary** (0.5 day)
   - Add "Generate Captions" button to clip items
   - Implement progress indicator during generation
   - Show "Captions" badge for clips with subtitles
   - Subscribe to progress events

6. **VTT Conversion & Player Integration** (0.5 day)
- Implement SRT to VTT conversion utility
- Create function to load SRT file as VTT object URL
   - Integrate HTML5 `<track>` element in VideoPlayer
   - Handle subtitle loading and cleanup

7. **Export Integration** (0.5 day)
   - Add "Include Captions" checkbox to ExportModal
   - Pass subtitle enable flag to export handler
   - Update export service to burn captions when enabled

8. **Storage & File Management** (0.5 day)
   - Implement directory management function for subtitle storage
   - Update media clip interface with subtitle file path field
   - Handle subtitle file persistence

9. **Testing & Polish** (1 day)
   - Test caption generation with various audio qualities
   - Test SRT generation and validation
   - Test VTT conversion and player display
   - Test burned-in captions in exported videos
   - Test error handling and edge cases
   - Add loading states and user feedback

**Total Estimate:** ~5 days

---

## Success Metrics

- Users successfully generate captions for 90%+ of clips with audio
- Caption generation completes in reasonable time (<2 minutes for 5-minute video)
- Captions display correctly in video player with proper timing
- Exported videos with burned-in captions are accessible and readable
- Error messages are clear when OpenAI API key is missing or invalid

---

## Risks & Mitigations

### OpenAI API Dependency

- **Risk:** Requires internet connection and API key; not truly offline
- **Mitigation:** Clear messaging about API requirement; fallback error handling
- **Future:** Consider local Whisper integration for offline support

### API Costs

- **Risk:** OpenAI API usage incurs costs per minute of audio transcribed
- **Mitigation:** Document costs in UI/tooltips; warn users about usage
- **Future:** Support user-configurable models or local alternatives

### Transcription Accuracy

- **Risk:** API may have lower accuracy for poor audio quality or accents
- **Mitigation:** Handle errors gracefully; allow regeneration
- **Fallback:** Users can regenerate captions if accuracy is poor

### File Management

- **Risk:** SRT files may accumulate over time
- **Mitigation:** Store in organized directory structure; allow deletion
- **Future:** Add cleanup utilities for orphaned subtitle files

### Timing Sync Issues

- **Risk:** Caption timestamps may drift for trimmed/edited clips
- **Mitigation:** Use segment filtering and offsetting function for trimmed clips
- **Future:** Regenerate captions after significant edits if needed

---

## Future Enhancements

- **Local Transcription:** Support local Whisper model for offline transcription
- **Transcript Editing:** UI to edit generated captions directly in ClipForge
- **Multiple Formats:** Export VTT, ASS, or other subtitle formats
- **Language Detection:** Automatically detect and set caption language
- **Batch Processing:** Generate captions for multiple clips at once
- **Caption Styling:** Customize caption appearance in burned-in exports
- **Search Functionality:** Search transcripts to find specific moments (requires transcript data storage)
- **Click-to-Seek:** Click transcript segments to jump to timestamps (requires transcript UI)

---

## Conclusion

Caption generation enhances ClipForge's accessibility and distribution capabilities. By integrating OpenAI's transcription API, users can quickly generate professional captions for their videos, display them during preview, and include them in exports for wider accessibility.

**Current Implementation Status:** ✅ Complete

- OpenAI API integration for transcription
- Audio extraction from video
- SRT file generation
- Caption display in video player (VTT conversion)
- Burned-in captions in exports
- Progress indicators and error handling

**Next Steps for Enhancement:**

- Consider local transcription options for offline support
- Add transcript editing UI for caption correction
- Expand export format options (VTT, ASS)
- Add batch caption generation
