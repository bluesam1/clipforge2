export interface MediaFile {
  id: string;
  path: string;
  name: string;
  type: 'video' | 'audio';
  duration: number;
  width: number;
  height: number;
  fps: number;
  size: number;
  thumbnailPath?: string;
  hash: string;
  createdAt: string;
  /** Optional absolute path to generated subtitles (SRT) for this media */
  subtitlesPath?: string | null;
}

export interface IClipForgeAPI {
  media: {
    import: (paths: string[]) => Promise<MediaFile[]>;
    remove: (id: string) => Promise<void>;
    getThumbnail: (id: string) => Promise<string>;
  };
  file: {
    openDialog: (options: Electron.OpenDialogOptions) => Promise<string[] | null>;
    saveDialog: (options: Electron.SaveDialogOptions) => Promise<string | null>;
    getVideosPath: () => Promise<string>;
    showItemInFolder: (path: string) => Promise<void>;
  };
  project: {
    save: (projectPath: string) => Promise<void>;
    load: (projectPath: string) => Promise<MediaFile[]>;
  };
  export: {
    start: (settings: any, timeline: any, clips: any[], tracks: any[], media: MediaFile[]) => Promise<void>;
    cancel: () => Promise<void>;
    onProgress: (callback: (data: { step: string; percent: number; estimatedTimeRemaining?: number }) => void) => void;
    onComplete: (callback: (data: { outputPath: string; fileSize: number; duration: number }) => void) => void;
    onError: (callback: (data: { error: string; code?: string; details?: string }) => void) => void;
  };
  recording: {
    getSources: () => Promise<any[]>;
    saveFile: (data: { buffer: string; filename: string }) => Promise<string>;
    convertToMP4: (data: { inputPath: string; outputPath: string; quality?: string }) => Promise<string>;
    getProjectPath: () => Promise<string>;
    requestPermissions: () => Promise<boolean>;
  };
  captions: {
    generate: (clipId: string, videoPath: string) => Promise<{ success: boolean; srtPath?: string; error?: string; details?: string }>;
    onProgress: (callback: (data: { clipId: string; phase: string; message?: string; progress?: number; errorMessage?: string }) => void) => () => void;
  };
}
