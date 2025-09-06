import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Volume2, RotateCcw } from "lucide-react";

interface Track {
  id: string;
  name: string;
  gain?: number;
  pan?: number;
}

const mockTracks: Track[] = [
  { id: "1", name: "Vocal_Lead.wav" },
  { id: "2", name: "Guitar_Rhythm.wav" },
  { id: "3", name: "Bass_Line.wav" },
  { id: "4", name: "Drums_Kit.wav" },
  { id: "5", name: "Piano_Harmony.wav" },
  { id: "6", name: "Strings_Section.wav" },
];

const TrackList = () => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Volume2 className="h-5 w-5" />
          Project Tracks
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {mockTracks.map((track) => (
          <div
            key={track.id}
            className="flex items-center justify-between rounded-lg border p-3 transition-colors hover:bg-accent"
          >
            <div className="flex-1">
              <p className="font-medium text-foreground">{track.name}</p>
            </div>
            <div className="flex gap-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-1">
                <span>Gain:</span>
                {track.gain !== undefined ? (
                  <Badge variant="secondary">{track.gain}dB</Badge>
                ) : (
                  <span className="text-muted-foreground">--</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <RotateCcw className="h-3 w-3" />
                <span>Pan:</span>
                {track.pan !== undefined ? (
                  <Badge variant="secondary">{track.pan > 0 ? 'R' : 'L'}{Math.abs(track.pan)}</Badge>
                ) : (
                  <span className="text-muted-foreground">--</span>
                )}
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

export default TrackList;