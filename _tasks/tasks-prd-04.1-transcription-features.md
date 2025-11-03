# Tasks: PRD 04.1 Transcription Features

> **Parent Document:** [PRD 04.1 Transcription Features](prd%2004.1%20transcription%20features.md)  
> **Phase:** 4.1 (Post-Recording)  
> **Dependencies:** Phase 4 (Recording) ✅ Complete, Phase 2 (Timeline Core) ✅ Complete  
> **Goal:** Add automatic caption generation using OpenAI API, display captions in video player, and support burned-in captions in exports

## Relevant Files

- `src/main/services/transcription.ts` - OpenAI API integration for audio transcription with timestamped segments
- `src/main/ipc/transcription-handler.ts` - IPC handler for caption generation requests with progress events
- `src/renderer/src/utils/captions.ts` - SRT to VTT conversion utility and subtitle loading functions
- `src/renderer/src/components/MediaLibrary.tsx` - Add "Generate Captions" button and caption badge display
- `src/renderer/src/components/VideoPlayer.tsx` - Integrate HTML5 track element for subtitle display
- `src/renderer/src/components/ExportModal.tsx` - Add "Include Captions" checkbox for burned-in subtitles
- `src/main/services/ffmpeg.ts` - Add audio extraction function and subtitle directory management (created)
- `src/main/utils/exportBuilder.ts` - Update export service to burn captions when enabled
- `src/shared/types/media.ts` - Add subtitle file path field to MediaFile interface (updated)
- `src/shared/types/subtitles.ts` - TypeScript interfaces for subtitle segments and data (created)
- `src/renderer/src/types/subtitles.ts` - Re-export subtitle types for renderer (created)
- `src/shared/types/ipc.ts` - IPC channel types for caption generation requests and progress events (created)
- `src/main/ipc/transcription-handler.ts` - IPC handler for caption generation requests with progress events (created)
- `src/preload/index.ts` - Extend IPC bridge with caption generation API

## Tasks

- [x] 1.0 Transcription Service Implementation
  - [x] 1.1 Create transcription service file `src/main/services/transcription.ts`
  - [x] 1.2 Initialize OpenAI client using API key from environment variables
  - [x] 1.3 Support model selection via environment variable (defaults to 'gpt-4o-transcribe')
  - [x] 1.4 Implement transcription function to convert audio to text with timestamps
  - [x] 1.5 Call transcription API with verbose_json format to receive timestamped segments
  - [x] 1.6 Map API response segments to internal subtitle segment format (start time, end time, text)
  - [x] 1.7 Return subtitle data object with ordered segments
  - [x] 1.8 Implement error handling for API failures and invalid responses

- [x] 2.0 Audio Extraction & SRT Generation
  - [x] 2.1 Add audio extraction function to FFmpeg service (`src/main/services/ffmpeg.ts`)
  - [x] 2.2 Configure audio extraction settings (mono, 16kHz sample rate, PCM S16LE codec)
  - [x] 2.3 Implement function to extract audio from video to temporary WAV file
  - [x] 2.4 Add SRT file generation function in transcription service
  - [x] 2.5 Create SRT timestamp formatting utility (HH:MM:SS,mmm format)
  - [x] 2.6 Ensure minimum duration of 0.5 seconds between start and end times
  - [x] 2.7 Skip empty segments and handle edge cases (empty segments, timing validation)
  - [x] 2.8 Use UTF-8 encoding for international character support

- [x] 3.0 IPC Handler & Progress Events
  - [x] 3.1 Create IPC handler file `src/main/ipc/transcription-handler.ts`
  - [x] 3.2 Add IPC channel types for caption generation requests and progress events to `src/shared/types/ipc.ts`
  - [x] 3.3 Implement caption generation request handler with input validation (clipId, videoPath)
  - [x] 3.4 Create progress event emitter function to send updates to renderer
  - [x] 3.5 Implement three-phase progress updates (extract audio 5%, transcribe 50%, generate SRT 80%)
  - [x] 3.6 Add completion event (100% progress) on success
  - [x] 3.7 Add error event with error message on failure
  - [x] 3.8 Implement temporary file cleanup after processing
  - [x] 3.9 Register IPC handler in main process

- [x] 4.0 Storage & File Management
  - [x] 4.1 Implement directory management function for subtitle storage in FFmpeg service
  - [x] 4.2 Create 'subtitles' subdirectory in user data directory if it doesn't exist
  - [x] 4.3 Generate temporary WAV file path using clipId and timestamp
  - [x] 4.4 Generate output SRT file path using clipId
  - [x] 4.5 Create subtitle types file `src/renderer/src/types/subtitles.ts` with SubtitleSegment and SubtitleData interfaces
  - [x] 4.6 Update MediaClip interface with subtitle file path field in `src/shared/types/media.ts`

- [x] 5.0 MediaLibrary UI Integration
  - [x] 5.1 Extend IPC bridge with caption generation API in preload script
  - [x] 5.2 Add caption generation IPC wrapper functions in `src/renderer/src/utils/ipcWrappers.ts`
  - [x] 5.3 Update MediaLibrary component to track generating state for each clip (use Set to store clip IDs)
  - [x] 5.4 Subscribe to caption generation progress events via IPC
  - [x] 5.5 Add "Generate Captions" button to clip items in MediaLibrary
  - [x] 5.6 Display "Captions" badge for clips that already have subtitles
  - [x] 5.7 Implement caption generation handler on button click with duplicate request prevention
  - [x] 5.8 Update clip with subtitle path on success
  - [x] 5.9 Show error message on failure
  - [x] 5.10 Disable button while generation is in progress
  - [x] 5.11 Show "Generating…" text during processing

- [x] 6.0 VTT Conversion & Video Player Integration
  - [x] 6.1 Create captions utility file `src/renderer/src/utils/captions.ts`
  - [x] 6.2 Implement SRT to VTT conversion utility (normalize line endings, replace comma with dot in timestamps, add WEBVTT header)
  - [x] 6.3 Create function to load SRT file as VTT object URL via IPC
  - [x] 6.4 Update VideoPlayer component to accept subtitle file path prop (string | null)
  - [x] 6.5 Maintain state for VTT object URL in VideoPlayer
  - [x] 6.6 Use React useEffect hook to handle subtitle loading and cleanup
  - [x] 6.7 Load subtitles when subtitle path changes (convert SRT to VTT and generate object URL)
  - [x] 6.8 Clean up object URL when component unmounts or path changes
  - [x] 6.9 Render HTML5 `<track>` element when subtitle URL is available with proper attributes (kind="subtitles", src, default)
  - [x] 6.10 Handle subtitle loading errors gracefully

- [x] 7.0 Export Integration for Burned-in Captions
  - [x] 7.1 Update ExportModal component to track subtitle enable state (defaults to true)
  - [x] 7.2 Determine if any clips have captions available (check for subtitle file path)
  - [x] 7.3 Add "Include Captions (burned-in)" checkbox to ExportModal
  - [x] 7.4 Configure checkbox state (checked when available and enabled, disabled when no captions available)
  - [x] 7.5 Pass subtitle enable flag to export handler
  - [x] 7.6 Update export service to accept subtitle enable flag in export options
  - [x] 7.7 Implement SRT parsing function to read and parse SRT file content into segment arrays
  - [x] 7.8 Implement segment filtering function for trimmed clips (filter and offset segments to clip time range)
  - [x] 7.9 Create temporary directory for adjusted SRT files using Electron's temp directory
  - [x] 7.10 Implement makeTempSrtForWindow function to create adjusted SRT files per clip with filtered/offset segments
  - [x] 7.11 Track temporary SRT file paths in array for cleanup
  - [x] 7.12 Add FFmpeg subtitle filter to export pipeline per clip when flag is enabled and clip has subtitles
  - [x] 7.13 Implement FFmpeg path escaping function for subtitle filter (handle special characters in file paths)
  - [x] 7.14 Clean up temporary SRT files after export completion (both success and error scenarios)
  - [x] 7.15 Clean up temporary directory after export completion

- [ ] 8.0 Testing & Polish
  - [ ] 8.1 Test caption generation with various audio qualities
  - [ ] 8.2 Test SRT generation and validation with different segment counts and formats
  - [ ] 8.3 Test VTT conversion and player display with various subtitle files
  - [ ] 8.4 Test burned-in captions in exported videos with single clip
  - [ ] 8.5 Test burned-in captions in exported videos with multiple clips (all with subtitles)
  - [ ] 8.6 Test burned-in captions in exported videos with multiple clips (some with subtitles, some without)
  - [ ] 8.7 Test segment filtering and offsetting for trimmed clips in multi-clip exports
  - [ ] 8.8 Test temporary SRT file creation and cleanup for multi-clip exports
  - [ ] 8.9 Test FFmpeg path escaping with special characters in file paths
  - [ ] 8.10 Test error handling for missing OpenAI API key
  - [ ] 8.11 Test error handling for invalid audio files
  - [ ] 8.12 Test subtitle loading and cleanup in video player
  - [ ] 8.13 Add loading states and user feedback during caption generation
  - [ ] 8.14 Verify progress indicators show correct phases (extract, transcribe, generate SRT)
  - [ ] 8.15 Test caption badge display in media library
  - [ ] 8.16 Test export checkbox behavior when captions are/aren't available
