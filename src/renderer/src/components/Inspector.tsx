import React, { useState, useEffect } from 'react';
import { useTimelineStore } from '../stores/timelineStore';
import { useMediaStore } from '../stores/mediaStore';
import { Clip } from '../types/media';
import { MediaFile } from '../types/media';
import { formatTime, formatDuration, formatPercentage } from '../utils/timeFormatting';

interface InspectorSectionProps {
  title: string;
  children: React.ReactNode;
}

const InspectorSection: React.FC<InspectorSectionProps> = ({ title, children }) => {
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{title}</h4>
      <div className="space-y-2">{children}</div>
    </div>
  );
};

interface InspectorRowProps {
  label: string;
  value: string | React.ReactNode;
}

const InspectorRow: React.FC<InspectorRowProps> = ({ label, value }) => {
  return (
    <div className="flex justify-between items-start">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      <span className="text-sm text-gray-900 text-right ml-4">{value}</span>
    </div>
  );
};

const EmptyInspectorState: React.FC = () => {
  return (
    <div className="p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">Inspector</h3>
      <div className="text-sm text-gray-500 space-y-1">
        <p>No clip selected</p>
        <p className="text-xs">Select a clip on the timeline to view its properties</p>
      </div>
    </div>
  );
};

interface ClipInspectorProps {
  clip: Clip;
  media: MediaFile | undefined;
  trackName: string;
}

const ClipInspector: React.FC<ClipInspectorProps> = ({ clip, media, trackName }) => {
  const sourceStartTime = clip.offset;
  const sourceEndTime = clip.offset + clip.duration;
  const [actualVolume, setActualVolume] = useState<number | null>(null);

  // Get the actual video element volume for this clip's track
  useEffect(() => {
    // Poll for video element volume periodically
    const intervalId = setInterval(() => {
      try {
        // Try to find the video element for this clip's track
        // We'll query the DOM for video elements and match by track
        const allVideos = document.querySelectorAll('video');
        let foundVolume: number | null = null;
        
        // Try to find the video element for the clip's track
        // Since we don't have a direct ref, we'll check all videos
        // The PreviewPlayer has track1 and track2 video elements
        if (allVideos.length > 0) {
          // Try to match by track ID - if clip is on track-1, check first video
          // This is a heuristic approach
          if (clip.trackId === 'track-1' && allVideos.length >= 1) {
            foundVolume = (allVideos[0] as HTMLVideoElement).volume;
          } else if (clip.trackId === 'track-2' && allVideos.length >= 2) {
            foundVolume = (allVideos[1] as HTMLVideoElement).volume;
          } else if (allVideos.length === 1) {
            // Only one video, use it regardless of track
            foundVolume = (allVideos[0] as HTMLVideoElement).volume;
          } else if (allVideos.length > 0) {
            // Multiple videos, try to find the active one
            for (const video of allVideos) {
              const htmlVideo = video as HTMLVideoElement;
              if (!htmlVideo.paused || htmlVideo.currentTime > 0) {
                foundVolume = htmlVideo.volume;
                break;
              }
            }
            // If no active video found, use the first one
            if (foundVolume === null) {
              foundVolume = (allVideos[0] as HTMLVideoElement).volume;
            }
          }
        }
        
        if (foundVolume !== null) {
          setActualVolume(foundVolume);
        } else {
          // Fallback to clip volume if we can't find a video element
          setActualVolume(clip.volume);
        }
      } catch (error) {
        // Fallback to clip volume on error
        setActualVolume(clip.volume);
      }
    }, 300); // Update every 300ms for more responsive updates

    return () => clearInterval(intervalId);
  }, [clip.trackId, clip.volume]);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="p-6 flex-shrink-0 border-b border-gray-200">
        <h3 className="text-lg font-semibold text-gray-900">Inspector</h3>
      </div>
      
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Timeline Position Section */}
        <InspectorSection title="Timeline Position">
          <InspectorRow label="Start" value={formatTime(clip.start)} />
          <InspectorRow label="End" value={formatTime(clip.end)} />
          <InspectorRow label="Duration" value={formatDuration(clip.duration)} />
          <InspectorRow label="Track" value={trackName} />
        </InspectorSection>

        {/* Trim Section */}
        <InspectorSection title="Trim">
          <InspectorRow label="Source Start" value={formatTime(sourceStartTime)} />
          <InspectorRow label="Source End" value={formatTime(sourceEndTime)} />
        </InspectorSection>

        {/* Audio Section */}
        <InspectorSection title="Audio">
          <InspectorRow 
            label="Volume" 
            value={formatPercentage(actualVolume !== null ? actualVolume : clip.volume)} 
          />
        </InspectorSection>

        {/* Media Info Section */}
        {media && (
          <InspectorSection title="Media Info">
            <InspectorRow label="File Name" value={media.name} />
            <InspectorRow label="Type" value={media.type} />
            <InspectorRow label="Duration" value={formatDuration(media.duration)} />
            {media.type === 'video' && (
              <>
                <InspectorRow label="Resolution" value={`${media.width} × ${media.height}`} />
                <InspectorRow label="FPS" value={media.fps.toFixed(2)} />
              </>
            )}
          </InspectorSection>
        )}
      </div>
    </div>
  );
};

export const Inspector: React.FC = () => {
  const { selectedClipId, clips, tracks } = useTimelineStore();
  const { media } = useMediaStore();

  const selectedClip = selectedClipId 
    ? clips.find(c => c.id === selectedClipId) 
    : null;
  
  const clipMedia = selectedClip 
    ? media.find(m => m.id === selectedClip.mediaId) 
    : undefined;

  const trackName = selectedClip
    ? tracks.find(t => t.id === selectedClip.trackId)?.name || selectedClip.trackId
    : '';

  if (!selectedClip) {
    return <EmptyInspectorState />;
  }

  return <ClipInspector clip={selectedClip} media={clipMedia} trackName={trackName} />;
};

export default Inspector;
