import { useEffect, useState, type CSSProperties } from "react";
import type { Fallout2Direction } from "@/lib/fallout2-hd";

export function Fallout2PreviewStage({
  frames,
  direction,
  actionLabel,
  onUpdateFrames,
}: {
  frames: string[];
  direction: Fallout2Direction;
  actionLabel: string;
  onUpdateFrames: (frames: string[]) => void;
}) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(frames.length > 1);

  useEffect(() => {
    setFrame(0);
  }, [direction, actionLabel, frames]);

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const timer = window.setInterval(() => {
      setFrame((value) => (value + 1) % frames.length);
    }, 180);
    return () => window.clearInterval(timer);
  }, [playing, frames]);

  const shown = frames[frame % Math.max(frames.length, 1)] ?? "";

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, width: "100%" }}>
      <div
        style={{
          position: "relative",
          width: 280,
          height: 300,
          display: "grid",
          placeItems: "end center",
        }}
      >
        <div
          aria-hidden
          style={{
            position: "absolute",
            bottom: 36,
            width: 168,
            height: 84,
            background: "linear-gradient(180deg, #3d4638, #242820)",
            border: "1px solid #5c6848",
            transform: "rotateX(58deg) rotateZ(45deg)",
            boxShadow: "0 18px 30px rgba(0,0,0,0.35)",
          }}
        />
        {shown ? (
          <img src={shown} alt="" style={{ position: "relative", height: 220, objectFit: "contain", zIndex: 1 }} />
        ) : (
          <p style={{ position: "relative", color: "#8b9298", zIndex: 1 }}>No frame for {direction}</p>
        )}
      </div>
      <p style={{ margin: 0, color: "#d4a038", fontWeight: 700 }}>
        {actionLabel} · {direction}
        {frames.length > 1 ? ` · ${frame + 1}/${frames.length}` : ""}
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" onClick={() => setPlaying((value) => !value)} style={buttonStyle}>
          {playing ? "Pause" : "Play"}
        </button>
        <label style={{ ...buttonStyle, cursor: "pointer" }}>
          Replace frames
          <input
            type="file"
            accept="image/png,image/webp"
            multiple
            hidden
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              if (!files.length) return;
              void Promise.all(files.map(readFile)).then(onUpdateFrames);
              event.target.value = "";
            }}
          />
        </label>
      </div>
    </div>
  );
}

const buttonStyle: CSSProperties = {
  background: "#141618",
  color: "#e6e2d8",
  border: "1px solid #383e45",
  borderRadius: 6,
  padding: "6px 10px",
  fontSize: 13,
};

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that frame."));
    reader.readAsDataURL(file);
  });
}
