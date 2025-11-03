# System Patterns: ClipForge

## Architecture Overview

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Electron App                         │
├─────────────────┬─────────────────┬─────────────────────┤
│   Main Process  │   Preload       │   Renderer Process  │
│                 │                 │   (React + TS)      │
├─────────────────┼─────────────────┼─────────────────────┤
│ • App lifecycle │ • IPC bridge    │ • UI Components     │
│ • Window mgmt   │ • Type safety   │ • State management  │
│ • FFmpeg spawn  │ • Security      │ • Timeline engine   │
│ • File I/O      │ • API exposure  │ • Preview player    │
└─────────────────┴─────────────────┴─────────────────────┘
```

### Core Design Principles

#### 1. Security-First Architecture

- **Context Isolation:** Enabled by default, preload script provides secure IPC bridge
- **No Node.js in Renderer:** All file system access through main process
- **Sandboxed Renderer:** Limited API surface, controlled permissions

#### 2. Local-First Data Management

- **Project-Based Storage:** Each project is a folder with structured data
- **No Cloud Dependencies:** All processing happens locally
- **Offline Capable:** Full functionality without internet

#### 3. Performance-Oriented Design

- **Worker Processes:** FFmpeg runs in separate processes
- **Efficient State Management:** Zustand for minimal re-renders
- **Canvas-Based Timeline:** Smooth rendering with many clips
- **Proxy System:** Lightweight previews for large files

## Phase 1-4 Implementation Patterns

### Media Import & Preview System

#### File Processing Pipeline
```
User Action → File Validation → FFmpeg Processing → State Update → UI Refresh
     ↓              ↓                ↓                ↓            ↓
  Drag/Drop → Format Check → Metadata + Thumbnail → Zustand → React Re-render
```

#### Key Implementation Details

**1. Custom Protocol for Local Files**
- **Problem**: Electron security prevents direct `file://` access
- **Solution**: Custom `clipforge://` protocol with proper CSP headers
- **Pattern**: `protocol.registerFileProtocol()` + HTML meta CSP

**2. FFmpeg Integration**
- **Libraries**: `@ffmpeg-installer/ffmpeg` + `@ffprobe-installer/ffprobe`
- **Pattern**: Async processing with timeout and error handling
- **Metadata**: FFprobe for structured JSON output
- **Thumbnails**: FFmpeg with `-y` flag for non-interactive operation

**3. State Management with Video Switching**
- **Pattern**: Reset playback state when media ID changes
- **Implementation**: `useEffect` with `media.id` dependency
- **Result**: Clean state transitions between videos

**4. Error Handling Strategy**
- **Toast Notifications**: User-friendly error messages
- **Graceful Degradation**: Continue processing other files if one fails
- **Optional Thumbnails**: Import succeeds even if thumbnail generation fails

### Timeline System

#### Multi-Track Architecture
```
Timeline Container
├── TimelineRuler (intelligent time markers)
├── Track 1 (main video)
│   └── TimelineClip (drag, trim, split)
├── Track 2 (overlay)
│   └── TimelineClip (drag, trim, split)
└── Playhead (draggable, snapping)
```

#### Key Implementation Details

**1. Service-Based Video Synchronization**
- **TimelinePlayer Service**: Handles video sync and playback coordination
- **Multi-track Support**: Separate video elements for each track
- **Synchronized Playback**: Both tracks play simultaneously with proper timing
- **Manual Seek Detection**: Pauses playback when user drags playhead

**2. Intelligent Zoom System**
- **Exponential Scaling**: 1% = 1px/s, 100% = 1000px/s
- **Smart Time Markers**: Adapt intervals based on zoom level
- **Smooth Transitions**: Gradual scaling from overview to frame-level precision

**3. Advanced Clip Operations**
- **Drag & Drop**: From media library to timeline tracks
- **Trimming**: Visual indicators show trimmed seconds
- **Splitting**: Creates two separate clips at playhead position
- **Snapping**: Clips snap to playhead and other clip edges

**4. State Management Architecture**
- **Separate Stores**: `mediaStore` for media library, `timelineStore` for timeline
- **Service Integration**: TimelinePlayer service coordinates video playback
- **Event-Driven Updates**: Real-time synchronization between timeline and preview

**5. Volume Control Pattern**
- **Global Volume Control**: User-facing volume slider in preview player controls
- **Persistent State**: Volume state stored in component, synced with video elements
- **No Automatic Override**: Clip volume property exists but doesn't override user's global volume setting
- **Inspector Display**: Inspector polls actual video element volume for accurate display

## Component Architecture

### State Management Pattern

```typescript
// Separate stores for different concerns
interface MediaState {
  // Media library management
  media: MediaFile[];
  selectedMediaId: string | null;
  isImporting: boolean;
  
  // Actions
  importMedia: (files: File[]) => Promise<void>;
  selectMedia: (id: string) => void;
  removeMedia: (id: string) => void;
}

interface TimelineState {
  // Timeline data
  tracks: Track[];
  clips: Clip[];
  timeline: Timeline;
  selectedClipId: string | null;
  
  // Actions
  addClip: (mediaId: string, trackId: string, start: number, duration: number) => void;
  moveClip: (clipId: string, newStart: number, newTrackId?: string) => void;
  trimClip: (clipId: string, newStart: number, newEnd: number) => void;
  splitClip: (clipId: string, splitTime: number) => void;
  deleteClip: (clipId: string) => void;
  setPlayhead: (playhead: number) => void;
  setZoom: (zoom: number) => void;
  toggleSnap: () => void;
}

// Volume Control Pattern
// - Global volume control in preview player (user-facing)
// - Volume state persists in component state
// - Clip volume property exists but doesn't override user settings
// - Inspector displays actual video element volume via polling
```

### Component Hierarchy

```
App
├── AppShell
│   ├── MediaLibrary
│   │   ├── MediaItem (draggable)
│   │   └── ImportButton
│   ├── PreviewPlayer
│   │   ├── VideoPlayer (Track 1)
│   │   ├── VideoPlayer (Track 2)
│   │   └── MultiTrackPlaybackControls
│   ├── Timeline
│   │   ├── TimelineRuler (intelligent markers)
│   │   ├── TimelineTrack (Track 1)
│   │   │   └── TimelineClip (trim, split, drag)
│   │   ├── TimelineTrack (Track 2)
│   │   │   └── TimelineClip (trim, split, drag)
│   │   ├── Playhead (snapping)
│   │   └── TimelineControls (zoom, snap, split, delete)
│   ├── Inspector
│   │   ├── ClipInspector (read-only properties)
│   │   └── EmptyInspectorState
│   └── RecordingPanel
│       ├── SourcePicker
│       ├── DevicePicker
│       └── PreviewCanvas
```

## Data Flow Patterns

### 1. Media Import Flow

```
User Action → DropZone → IPC → Main Process → FFmpeg → Metadata → State Update → UI Render
```

### 2. Timeline Editing Flow

```
User Action → Component → State Action → State Update → Timeline Re-render → Preview Update
```

### 3. Export Flow

```
User Action → Export Dialog → IPC → Main Process → FFmpeg Commands → Progress Updates → Completion
```

## IPC Communication Pattern

### Secure API Surface

```typescript
// Preload exposes only what's needed
interface IClipForgeAPI {
  media: {
    import: (paths: string[]) => Promise<MediaFile[]>;
    remove: (id: string) => Promise<void>;
    getThumbnail: (id: string) => Promise<string>;
  };
  export: {
    start: (settings: ExportSettings) => Promise<void>;
    cancel: () => Promise<void>;
  };
  recording: {
    start: (settings: RecordingSettings) => Promise<void>;
    stop: () => Promise<void>;
  };
}
```

### Event-Driven Updates

```typescript
// Main process sends updates to renderer
event.sender.send('export:progress', {
  percent: 45,
  step: 'Processing clip 3',
});
event.sender.send('export:complete', { outputPath: '/path/to/video.mp4' });
```

## File System Patterns

### Project Structure

```
project.clipforge/
├── project.json          # Project metadata and state
├── media/                # Original imported files
│   ├── video1.mp4
│   └── audio1.wav
├── thumbnails/           # Generated thumbnails
│   ├── clip-1/
│   │   ├── thumb-0.jpg
│   │   └── thumb-1.jpg
│   └── clip-2/
├── proxies/              # Lightweight preview files
│   ├── video1-proxy.mp4
│   └── audio1-proxy.wav
├── renders/              # Exported videos
│   └── final-video.mp4
└── logs/                 # Debug and error logs
    └── export-2024-01-15.log
```

### Data Persistence

- **Project State:** JSON file with complete timeline state
- **Media References:** File paths and metadata
- **Auto-save:** Periodic saves to `.autosave.json`
- **Crash Recovery:** Last known good state restoration

## Error Handling Patterns

### 1. Graceful Degradation

```typescript
try {
  await processVideo(file);
} catch (error) {
  if (error.code === 'UNSUPPORTED_FORMAT') {
    showUserFriendlyError('This video format is not supported');
  } else {
    logError(error);
    showGenericError('Something went wrong. Please try again.');
  }
}
```

### 2. User-Friendly Messages

- **Technical errors** → **User-friendly explanations**
- **Error codes** → **Actionable guidance**
- **Logging** → **Debug information for support**

### 3. Recovery Strategies

- **Auto-save** → **Prevent data loss**
- **Validation** → **Catch errors early**
- **Fallbacks** → **Alternative approaches when possible**

## Performance Patterns

### 1. Lazy Loading

- **Thumbnails:** Generate on demand
- **Proxies:** Create when needed
- **Media:** Load metadata first, video on preview

### 2. Debouncing/Throttling

- **Auto-save:** 2-second delay after last change
- **Timeline updates:** 16ms throttling for smooth 60fps
- **Search:** 300ms debounce for media library

### 3. Memory Management

- **Object pooling:** Reuse timeline clip components
- **Cleanup:** Remove event listeners on unmount
- **Limits:** Cap undo/redo stack size

## Testing Patterns

### 1. Unit Testing

- **State management:** Test Zustand actions
- **Utilities:** Test helper functions
- **Components:** Test React components in isolation

### 2. Integration Testing

- **IPC communication:** Test main ↔ renderer
- **File operations:** Test with real files
- **FFmpeg integration:** Test with sample videos

### 3. E2E Testing

- **User workflows:** Complete import → edit → export
- **Cross-platform:** Test on macOS and Windows
- **Performance:** Test with large files and many clips

## Security Patterns

### 1. Input Validation

- **File paths:** Sanitize and validate
- **User input:** Escape and validate
- **IPC messages:** Type-check all data

### 2. Permission Management

- **File access:** Request only when needed
- **Recording:** Handle permissions gracefully
- **System access:** Minimal required permissions

### 3. Data Protection

- **Local storage:** No sensitive data in localStorage
- **Temporary files:** Clean up after use
- **Logs:** No sensitive information in logs

## Phase 4: Recording System Patterns

### Recording Architecture

#### Multi-Source Recording Pipeline
```
User Selection → Device Access → Stream Creation → Recording Service → File Processing
      ↓              ↓              ↓                ↓                    ↓
  Device Picker → getUserMedia → MediaStream → MediaRecorder → WebM → MP4 → Import
```

#### PiP Compositing System
```
Screen Stream + Webcam Stream → Canvas Compositing → Composite Stream → MediaRecorder
         ↓                           ↓                      ↓                ↓
    Electron API → Real-time Drawing → Canvas Stream → WebM Recording
```

### Recording Service Pattern

#### Service Class Structure
```typescript
class RecordingService {
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private stopPiPCompositing: (() => void) | null = null;
  
  async startRecording(settings: RecordingSettings): Promise<void>
  async stopRecording(settings?: RecordingSettings): Promise<RecordingResult>
  private async getMediaStream(settings: RecordingSettings): Promise<MediaStream>
  private async getScreenCaptureStream(settings: RecordingSettings): Promise<MediaStream>
  private async createPiPCompositeStream(screenStream: MediaStream, settings: RecordingSettings): Promise<MediaStream>
  private cleanup(): void
}
```

#### Key Design Patterns

1. **Resource Management Pattern**
   - Cleanup functions for MediaStream, MediaRecorder, and animation loops
   - Proper disposal of resources to prevent memory leaks
   - Immediate cleanup on recording stop

2. **Fallback Pattern**
   - Primary: `getDisplayMedia` for screen capture
   - Fallback: Electron `desktopCapturer` API
   - Graceful degradation for unsupported features

3. **Staging Workflow Pattern**
   - Record to WebM format
   - Stage recordings for processing
   - Convert to MP4 on panel close
   - Auto-import to media library

4. **Animation Cleanup Pattern**
   - Store animation ID for tracking
   - Provide cleanup function on service instance
   - Stop animation immediately on recording stop
   - Multiple cleanup points for safety

5. **Recording Duration Calculation Pattern**
   - **Problem:** Duration calculation included post-processing time
   - **Solution:** Calculate duration immediately when `mediaRecorder.onstop` fires
   - **Implementation:**
     - Set `stopTime` to `Date.now()` in `onstop` handler
     - Calculate `actualRecordingDuration = stopTime - startTime`
     - Use this calculated duration, not duration from service result
     - Reset `startTime`, `stopTime`, and `actualRecordingDuration` in `cleanup()`

6. **Recording Start Timing Pattern**
   - **Problem:** Recording start timing unreliable with delayed `onstart` events
   - **Solution:** Set `startTime` immediately before `mediaRecorder.start()`
   - **Implementation:**
     - Set `this.startTime = Date.now()` immediately before `mediaRecorder.start()`
     - `onstart` handler only logs and optionally refines timing if event fires within 500ms
     - Ensures `startTime` is always valid, even if `onstart` is delayed

### Device Management Patterns

#### Device Selection UI
```typescript
interface DevicePickerProps {
  devices: MediaDeviceInfo[];
  selectedDeviceId?: string;
  onDeviceSelect: (deviceId: string) => void;
  deviceType: 'camera' | 'microphone' | 'screen';
}
```

#### Device Access Pattern
1. **Permission Request** → User grants access
2. **Device Enumeration** → Get available devices
3. **Device Selection** → User chooses device
4. **Stream Creation** → Create MediaStream with device constraints
5. **Preview Display** → Show live preview in UI

### Error Handling Patterns

#### Recording Error Recovery
```typescript
try {
  // Attempt primary recording method
  stream = await getDisplayMedia(constraints);
} catch (primaryError) {
  // Fallback to Electron desktopCapturer
  try {
    stream = await getUserMedia(electronConstraints);
  } catch (fallbackError) {
    // Graceful degradation
    throw new Error('Recording not supported');
  }
}
```

#### Resource Cleanup Pattern
```typescript
private cleanup(): void {
  // Stop PiP animation
  if (this.stopPiPCompositing) {
    this.stopPiPCompositing();
    this.stopPiPCompositing = null;
  }
  
  // Stop media tracks
  if (this.mediaStream) {
    this.mediaStream.getTracks().forEach(track => track.stop());
    this.mediaStream = null;
  }
  
  // Clear MediaRecorder
  this.mediaRecorder = null;
}
```

### State Management Patterns

#### Recording Store Structure
```typescript
interface RecordingStore {
  // Settings
  settings: RecordingSettings;
  
  // State
  isRecording: boolean;
  isPaused: boolean;
  recordingState: RecordingState;
  
  // Staging
  stagedRecordings: StagedRecording[];
  
  // Actions
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  addStagedRecording: (recording: StagedRecording) => void;
  processStagedRecordings: () => Promise<void>;
}
```

#### Settings Persistence Pattern
```typescript
// Store settings in localStorage with migration
persist(
  (set, get) => ({ /* store implementation */ }),
  {
    name: 'recording-store',
    partialize: (state) => ({ settings: state.settings }),
    onRehydrateStorage: () => (state) => {
      // Migration logic for new settings
      if (state?.settings?.outputFormat === undefined) {
        state.settings.outputFormat = 'mp4';
      }
    }
  }
)
```

## Inspector Pattern

### Inspector Architecture

The Inspector component displays read-only properties of selected timeline clips. It provides real-time feedback about clip properties including timeline position, trim settings, audio properties, and media information.

#### Key Implementation Details

**1. Volume Display Pattern**
- **Problem:** Inspector showed stored `clip.volume` (always 100%) instead of actual playback volume
- **Solution:** Poll actual video element volume and display it
- **Implementation:**
  - Inspector polls video elements every 300ms
  - Matches video element to clip's track (track-1 or track-2)
  - Falls back to `clip.volume` if video element not found
  - Displays actual playback volume, not stored property

**2. Read-Only Property Display**
- Inspector displays clip properties but doesn't allow editing
- Properties shown: Timeline Position (Start, End, Duration, Track), Trim (Source Start, Source End), Audio (Volume), Media Info (File Name, Type, Duration, Resolution, FPS)
- Transform section removed as properties aren't editable per clip

**3. Selection-Based Display**
- Inspector only shows content when a clip is selected
- Empty state shown when no clip selected
- Updates automatically when selection changes

## Extension Patterns

### 1. Plugin Architecture (Future)

```typescript
interface Plugin {
  name: string;
  version: string;
  install: (app: ClipForgeApp) => void;
  uninstall: () => void;
}
```

### 2. Theme System

```typescript
interface Theme {
  name: string;
  colors: ColorPalette;
  spacing: SpacingScale;
  typography: TypographyScale;
}
```

### 3. Export Presets

```typescript
interface ExportPreset {
  name: string;
  settings: ExportSettings;
  description: string;
}
```

## Monitoring and Analytics

### 1. Error Tracking

- **Crash reports:** Automatic collection
- **Error logging:** Detailed error information
- **Performance metrics:** Memory usage, render times

### 2. Usage Analytics (Privacy-Conscious)

- **Feature usage:** Which features are used most
- **Performance data:** Export times, memory usage
- **No personal data:** No video content or personal information

### 3. Update System

- **Version checking:** Check for updates on launch
- **Update notifications:** Inform users of new versions
- **Rollback capability:** Revert to previous version if needed
