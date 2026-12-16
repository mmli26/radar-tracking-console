import type { Track } from "../protocol";
import { trackName } from "./drawScope";

const KNOTS_PER_MPS = 1.94384;

interface Props {
  tracks: Track[];
  selectedId: number | null;
  onSelect(id: number): void;
}

export function TrackTable({ tracks, selectedId, onSelect }: Props) {
  // Clutter starts many short-lived tentative tracks. Listing them would bury the real ones.
  const established = tracks.filter((track) => track.status !== "tentative");
  const tentative = tracks.length - established.length;
  return (
    <div className="track-list">
      {established.length > 0 ? (
        <Rows tracks={established} selectedId={selectedId} onSelect={onSelect} />
      ) : (
        <p className="hint">No tracks</p>
      )}
      {tentative > 0 && <p className="hint">Plus {tentative} tentative, not yet confirmed</p>}
    </div>
  );
}

function Rows({ tracks, selectedId, onSelect }: Props) {
  return (
    <table className="tracks">
      <thead>
        <tr>
          <th scope="col">Track</th>
          <th scope="col">Status</th>
          <th scope="col">Speed, kt</th>
          <th scope="col">Heading, °</th>
          <th scope="col">Range, km</th>
        </tr>
      </thead>
      <tbody>
        {tracks.map((track) => (
          // The button makes the row work from the keyboard; its clicks bubble up to here.
          <tr
            key={track.id}
            className={`${track.status}${track.id === selectedId ? " selected" : ""}`}
            onClick={() => onSelect(track.id)}
          >
            <td>
              <button aria-pressed={track.id === selectedId}>{trackName(track.id)}</button>
            </td>
            <td className="state">{track.status}</td>
            <td>{Math.round(Math.hypot(track.vx, track.vy) * KNOTS_PER_MPS)}</td>
            <td>{heading(track)}</td>
            <td>{(Math.hypot(track.x, track.y) / 1000).toFixed(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Direction of travel, clockwise from north, as 000 to 359. */
function heading({ vx, vy }: Track): string {
  const degrees = Math.round((Math.atan2(vx, vy) * 180) / Math.PI);
  return String((degrees + 360) % 360).padStart(3, "0");
}
