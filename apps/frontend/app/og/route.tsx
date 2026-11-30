import { ImageResponse } from "next/og";
import { renderSVG } from "uqr";
import { getSiteOrigin, roomSocialPath } from "../../lib/site-metadata";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const room = searchParams.get("room");
  const path = roomSocialPath(kind, room);
  if (path) {
    const origin = getSiteOrigin();
    const svg = renderSVG(new URL(path, origin).href, { ecc: "M", border: 4 });
    const qr = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    return new ImageResponse(
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: 88,
          color: "#fff",
          background: "#030712",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <span style={{ fontSize: 30, color: "#f9cb28" }}>Story Poker</span>
          <span style={{ fontSize: 58, fontWeight: 700 }}>
            {kind === "retro" ? "Retrospective room" : "Planning room"}
          </span>
          <span style={{ fontSize: 28 }}>Scan to join</span>
        </div>
        {/* eslint-disable-next-line next/no-img-element -- ImageResponse rasterizes the inline QR. */}
        <img src={qr} width={400} height={400} alt="Room invitation QR code" />
      </div>,
      { width: 1200, height: 630 }
    );
  }

  if (kind !== null || room !== null)
    return new Response(null, { status: 400 });

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        height: "100%",
        width: "100%",
        fontWeight: 700,
        background: "hsl(224 71% 4%)",
      }}
    >
      <div
        style={{
          right: 120,
          bottom: 72,
          position: "absolute",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "flex-start",
        }}
      >
        <span
          style={{
            fontSize: 20,
            color: "white",
          }}
        >
          story-poker.rake.lt
        </span>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "flex-start",
          alignItems: "center",
          padding: "20px 120px",
          fontSize: 128,
          width: "75%",
          textAlign: "left",
          color: "white",
          lineHeight: 1.2,
        }}
      >
        <span
          style={{
            backgroundImage:
              "linear-gradient(90deg, rgb(255, 77, 77), rgb(249, 203, 40))",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          Streamline estimation sessions
        </span>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
    }
  );
}
