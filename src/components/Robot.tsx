export function Robot({ mood }: { mood: "idle" | "talk" | "listen" | "happy" }) {
  return (
    <div className={`ian-bot mood-${mood}`} aria-hidden="true">
      <div className="ian-glow" />
      <div className="ian-antenna">
        <i />
      </div>
      <div className="ian-head">
        <div className="ian-eyes">
          <span />
          <span />
        </div>
        <div className="ian-mouth" />
      </div>
      <div className="ian-body">
        <b />
        <b />
        <b />
        <b />
      </div>
    </div>
  );
}
