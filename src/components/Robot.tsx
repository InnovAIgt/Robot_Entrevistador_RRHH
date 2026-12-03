export function Robot({ mood }: { mood: "idle" | "talk" | "listen" | "happy" }) {
  return (
    <div className={`robot mood-${mood}`} aria-hidden="true">
      <div className="antenna">
        <i />
      </div>
      <div className="head">
        <div className="eyes">
          <span />
          <span />
        </div>
        <div className="mouth" />
      </div>
      <div className="torso">
        <strong>RED</strong>
        <div className="wave">
          <b />
          <b />
          <b />
          <b />
        </div>
      </div>
    </div>
  );
}
